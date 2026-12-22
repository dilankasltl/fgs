import { Db, ObjectId } from "mongodb";
import type { LiveOrder } from "./excelParser";

export type FgsScanStatus = "allocated" | "excess";

export interface FgsScanRecord {
  _id?: ObjectId;
  barcode: string;
  pid2: string;
  tyreName: string;
  matchedOrderCol: string | null;
  matchedOrderNo: string;
  matchedOrderName: string;
  status: FgsScanStatus;
  fromOutInvert?: boolean;
  scannedAt: string;
}

export function normalizeBarcode(raw: string): string {
  return raw.trim().toUpperCase();
}

/**
 * Extracts PID2 from a scanned barcode such as "P-087308L230706493A" -> "P-087308"
 * (everything to the left of the first 'L').
 */
export function extractPid2FromBarcode(rawBarcode: string): string {
  const clean = normalizeBarcode(rawBarcode);
  const lIndex = clean.indexOf("L");
  if (lIndex > 0) {
    return clean.slice(0, lIndex).trim();
  }
  return clean;
}

export function parseBarcodeInput(input: string | string[]): string[] {
  const rawList = Array.isArray(input)
    ? input
    : input.split(/[\r\n,;]+/);

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawList) {
    const clean = normalizeBarcode(item);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }
  return result;
}

/**
 * Builds in-memory remaining capacity slots ordered by Excel column index (first matching order first).
 */
export function buildOrderSlotMap(orders: LiveOrder[]) {
  // pid2Upper -> array of { colLetter, orderNo, orderName, remaining }
  const map = new Map<
    string,
    Array<{
      colLetter: string;
      orderNo: string;
      orderName: string;
      capacity: number;
      used: number;
    }>
  >();

  const sortedOrders = [...orders].sort((a, b) => a.colIndex - b.colIndex);

  for (const order of sortedOrders) {
    for (const item of order.items) {
      const pidKey = item.pid2.trim().toUpperCase();
      if (!pidKey || item.qty <= 0) continue;
      let list = map.get(pidKey);
      if (!list) {
        list = [];
        map.set(pidKey, list);
      }
      list.push({
        colLetter: order.colLetter,
        orderNo: order.orderNo,
        orderName: order.orderName,
        capacity: item.qty,
        used: 0,
      });
    }
  }

  return map;
}

export function assignSlotForPid(
  slotMap: ReturnType<typeof buildOrderSlotMap>,
  pid2: string
): {
  matchedOrderCol: string | null;
  matchedOrderNo: string;
  matchedOrderName: string;
  status: FgsScanStatus;
} {
  const slots = slotMap.get(pid2.trim().toUpperCase());
  if (slots) {
    for (const slot of slots) {
      if (slot.used < slot.capacity) {
        slot.used += 1;
        return {
          matchedOrderCol: slot.colLetter,
          matchedOrderNo: slot.orderNo,
          matchedOrderName: slot.orderName,
          status: "allocated",
        };
      }
    }
  }
  return {
    matchedOrderCol: null,
    matchedOrderNo: "",
    matchedOrderName: "",
    status: "excess",
  };
}

/**
 * Re-allocates all existing FGS scans in FIFO order against current live-month orders.
 * Called after Dropbox re-sync or scan deletion so counts remain consistent.
 */
export async function reallocateAllScans(db: Db): Promise<void> {
  const orders = (await db
    .collection("orders")
    .find({}, { projection: { _id: 0 } })
    .sort({ colIndex: 1 })
    .toArray()) as unknown as LiveOrder[];

  const scans = (await db
    .collection("fgs_scans")
    .find({})
    .sort({ scannedAt: 1, _id: 1 })
    .toArray()) as unknown as FgsScanRecord[];

  if (scans.length === 0) return;

  const slotMap = buildOrderSlotMap(orders);
  const ops = scans.map((scan) => {
    const assigned = assignSlotForPid(slotMap, scan.pid2);
    return {
      updateOne: {
        filter: { _id: scan._id },
        $set: assigned,
      },
    };
  });

  // MongoDB bulkWrite requires { updateOne: { filter, update: { $set: ... } } }
  const bulkOps = ops.map((op) => ({
    updateOne: {
      filter: op.updateOne.filter,
      update: { $set: op.updateOne.$set },
    },
  }));

  await db.collection("fgs_scans").bulkWrite(bulkOps, { ordered: false });
}

export async function getFgsCountsByOrderAndPid(db: Db): Promise<{
  byOrderAndPid: Map<string, number>;
  byOrder: Map<string, number>;
}> {
  const rows = await db
    .collection("fgs_scans")
    .aggregate<{
      _id: { col: string | null; pid2: string };
      count: number;
    }>([
      { $match: { matchedOrderCol: { $ne: null } } },
      {
        $group: {
          _id: { col: "$matchedOrderCol", pid2: "$pid2" },
          count: { $sum: 1 },
        },
      },
    ])
    .toArray();

  const byOrderAndPid = new Map<string, number>();
  const byOrder = new Map<string, number>();

  for (const r of rows) {
    const col = r._id.col;
    const pid = (r._id.pid2 || "").trim().toUpperCase();
    if (!col || !pid) continue;
    byOrderAndPid.set(`${col}::${pid}`, r.count);
    byOrder.set(col, (byOrder.get(col) || 0) + r.count);
  }

  return { byOrderAndPid, byOrder };
}
