import { Db } from "mongodb";
import type { LiveOrder } from "./excelParser";

export interface GtScanRecord {
  barcode: string;
  pid2: string;
  tyreName: string;
  createDate: string;
  mergedAt: string;
  mergedBy: string;
  mergeScope: string;
}

export interface GtAllocationEntry {
  barcode: string;
  status: "allocated" | "waiting" | "completed_in_fgs";
  matchedOrderCol: string | null;
  matchedOrderNo: string;
  matchedOrderName: string;
}

export interface GtPendingResult {
  byOrderAndPid: Map<string, number>;
  byOrder: Map<string, number>;
  allocationByBarcode: Map<string, GtAllocationEntry>;
  stats: {
    totalMerged: number;
    alreadyInFgs: number;
    pendingTotal: number;
    allocatedToOrders: number;
    waitingForOrder: number;
  };
  scans: GtScanRecord[];
}

/**
 * Allocates GT merged barcodes (tbqualitycontrol) in FIFO order to open Live Month
 * orders, excluding barcodes already scanned into FGS, and capping each order item
 * at its remaining Balance (Order Qty - FGS). Leftovers remain waiting until an
 * order with available balance exists.
 */
export async function computeGtInspectionPending(
  db: Db,
  orders: LiveOrder[],
  fgsCounts: { byOrderAndPid: Map<string, number>; byOrder: Map<string, number> }
): Promise<GtPendingResult> {
  const [gtRaw, fgsRaw] = await Promise.all([
    db
      .collection("gt_scans")
      .find({}, { projection: { _id: 0 } })
      .sort({ createDate: 1, mergedAt: 1 })
      .toArray(),
    db
      .collection("fgs_scans")
      .find({}, { projection: { _id: 0, barcode: 1 } })
      .toArray(),
  ]);

  const scans = gtRaw as unknown as GtScanRecord[];
  const fgsBarcodeSet = new Set<string>(
    fgsRaw.map((d) => String(d.barcode || "").trim().toUpperCase()).filter(Boolean)
  );

  const byOrderAndPid = new Map<string, number>();
  const byOrder = new Map<string, number>();
  const allocationByBarcode = new Map<string, GtAllocationEntry>();

  const pidQueues = new Map<string, GtScanRecord[]>();
  let alreadyInFgs = 0;

  for (const scan of scans) {
    const bc = String(scan.barcode || "").trim().toUpperCase();
    const pid = String(scan.pid2 || "").trim().toUpperCase();
    if (!bc) continue;

    if (fgsBarcodeSet.has(bc)) {
      alreadyInFgs += 1;
      allocationByBarcode.set(bc, {
        barcode: bc,
        status: "completed_in_fgs",
        matchedOrderCol: null,
        matchedOrderNo: "",
        matchedOrderName: "",
      });
      continue;
    }

    if (!pid) continue;
    let q = pidQueues.get(pid);
    if (!q) {
      q = [];
      pidQueues.set(pid, q);
    }
    q.push(scan);
  }

  const sortedOrders = [...orders].sort((a, b) => a.colIndex - b.colIndex);
  let allocatedToOrders = 0;

  for (const order of sortedOrders) {
    for (const item of order.items || []) {
      const pidKey = item.pid2.trim().toUpperCase();
      if (!pidKey || (item.qty || 0) <= 0) continue;

      const fgsCount =
        fgsCounts.byOrderAndPid.get(`${order.colLetter}::${pidKey}`) || 0;
      const remainingBalance = Math.max(0, item.qty - fgsCount);
      if (remainingBalance <= 0) continue;

      const queue = pidQueues.get(pidKey);
      if (!queue || queue.length === 0) continue;

      const takeCount = Math.min(remainingBalance, queue.length);
      if (takeCount <= 0) continue;

      const taken = queue.splice(0, takeCount);
      const mapKey = `${order.colLetter}::${pidKey}`;
      byOrderAndPid.set(mapKey, (byOrderAndPid.get(mapKey) || 0) + takeCount);
      byOrder.set(order.colLetter, (byOrder.get(order.colLetter) || 0) + takeCount);
      allocatedToOrders += takeCount;

      for (const t of taken) {
        const bc = String(t.barcode || "").trim().toUpperCase();
        allocationByBarcode.set(bc, {
          barcode: bc,
          status: "allocated",
          matchedOrderCol: order.colLetter,
          matchedOrderNo: order.orderNo,
          matchedOrderName: order.orderName,
        });
      }
    }
  }

  let waitingForOrder = 0;
  for (const remainingList of pidQueues.values()) {
    for (const rem of remainingList) {
      const bc = String(rem.barcode || "").trim().toUpperCase();
      waitingForOrder += 1;
      allocationByBarcode.set(bc, {
        barcode: bc,
        status: "waiting",
        matchedOrderCol: null,
        matchedOrderNo: "",
        matchedOrderName: "",
      });
    }
  }

  const pendingTotal = scans.length - alreadyInFgs;

  return {
    byOrderAndPid,
    byOrder,
    allocationByBarcode,
    stats: {
      totalMerged: scans.length,
      alreadyInFgs,
      pendingTotal,
      allocatedToOrders,
      waitingForOrder,
    },
    scans,
  };
}
