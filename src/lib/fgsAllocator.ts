import { Db, ObjectId } from "mongodb";
import type { LiveOrder } from "./excelParser";
import {
  normalizeBarcode,
  extractPid2FromBarcode,
  parseBarcodeInput,
} from "./barcode";

export { normalizeBarcode, extractPid2FromBarcode, parseBarcodeInput };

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
export async function reallocateAllScans(db: Db): Promise<{
  totalScans: number;
  totalAllocated: number;
  totalExcess: number;
  newlyAllocatedFromExcess: number;
}> {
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

  if (scans.length === 0) {
    return {
      totalScans: 0,
      totalAllocated: 0,
      totalExcess: 0,
      newlyAllocatedFromExcess: 0,
    };
  }

  const slotMap = buildOrderSlotMap(orders);
  let totalAllocated = 0;
  let totalExcess = 0;
  let newlyAllocatedFromExcess = 0;

  const bulkOps: Array<{
    updateOne: {
      filter: { _id: ObjectId | undefined };
      update: {
        $set: {
          matchedOrderCol: string | null;
          matchedOrderNo: string;
          matchedOrderName: string;
          status: FgsScanStatus;
        };
      };
    };
  }> = [];

  for (const scan of scans) {
    const assigned = assignSlotForPid(slotMap, scan.pid2);
    if (assigned.status === "allocated") {
      totalAllocated += 1;
      if (scan.status === "excess") {
        newlyAllocatedFromExcess += 1;
      }
    } else {
      totalExcess += 1;
    }

    if (
      scan.matchedOrderCol !== assigned.matchedOrderCol ||
      scan.matchedOrderNo !== assigned.matchedOrderNo ||
      scan.matchedOrderName !== assigned.matchedOrderName ||
      scan.status !== assigned.status
    ) {
      bulkOps.push({
        updateOne: {
          filter: { _id: scan._id },
          update: { $set: assigned },
        },
      });
    }
  }

  if (bulkOps.length > 0) {
    await db.collection("fgs_scans").bulkWrite(bulkOps, { ordered: false });
  }

  return {
    totalScans: scans.length,
    totalAllocated,
    totalExcess,
    newlyAllocatedFromExcess,
  };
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
