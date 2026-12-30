import { extractPid2FromBarcode, normalizeBarcode } from "./barcode";
import type { LiveOrder } from "./excelParser";
import {
  buildXlsxWorkbook,
  sanitizeSheetName,
  SheetCell,
  SheetSpec,
} from "./xlsxWriter";

export interface PdiScanRecord {
  barcode: string;
  pid2: string;
  tyreName: string;
  orderCol: string;
  orderNo: string;
  orderName: string;
  stencilNo: string;
  grade: string;
  inFgs: boolean;
  scannedAt: string;
  scannedBy: string;
}

export function extractBarcodeParts(rawBarcode: string): {
  barcode: string;
  pid2: string;
  stencilNo: string;
  grade: string;
} {
  const barcode = normalizeBarcode(rawBarcode);
  const pid2 = extractPid2FromBarcode(barcode);
  let rest = barcode.startsWith(pid2) ? barcode.slice(pid2.length) : barcode;
  let grade = "";
  if (rest.length >= 2 && /[A-Z]$/.test(rest)) {
    grade = rest.slice(-1);
    rest = rest.slice(0, -1);
  }
  const stencilNo = rest.replace(/^[LM]/, "") || rest;
  return { barcode, pid2, stencilNo, grade };
}

export function formatSriLankaDateTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString("en-GB", {
      timeZone: "Asia/Colombo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function quoteSheetRef(sheetName: string): string {
  return `'${sheetName.replace(/'/g, "''")}'`;
}

export function buildOrderPdiWorkbook(
  order: LiveOrder,
  scans: PdiScanRecord[]
): Buffer {
  const scansByPid = new Map<string, PdiScanRecord[]>();
  for (const s of scans) {
    const key = s.pid2.trim().toUpperCase();
    let list = scansByPid.get(key);
    if (!list) {
      list = [];
      scansByPid.set(key, list);
    }
    list.push(s);
  }

  const usedSheetNames = new Set<string>(["pid"]);
  const itemSheetsMeta = order.items.map((item, idx) => {
    const num = idx + 1;
    const rawName = `${num}. ${item.pid2 || `PID-${num}`}`;
    const sheetName = sanitizeSheetName(rawName, usedSheetNames);
    const pidKey = item.pid2.trim().toUpperCase();
    const pidScans = scansByPid.get(pidKey) || [];
    return { item, num, sheetName, pidScans };
  });

  // Sheet 1: PID summary sheet (modeled after example "PID " sheet)
  const summaryCells: SheetCell[] = [];
  const totalOrderQty = order.items.reduce((acc, it) => acc + (it.qty || 0), 0);
  const totalScanQty = itemSheetsMeta.reduce(
    (acc, m) => acc + m.pidScans.length,
    0
  );
  const totalBalance = totalScanQty - totalOrderQty;
  const orderComplete = totalOrderQty > 0 && totalScanQty >= totalOrderQty;

  summaryCells.push(
    {
      row: 1,
      col: 1,
      value: "Sundaram Lanka Tyres Ltd (SUN-TWS) — READY TO PDI SUMMARY",
      style: 3,
    },
    { row: 1, col: 7, value: orderComplete ? "COMPLETE" : "PENDING", style: orderComplete ? 7 : 8 }
  );

  // Row 2: Column Headers (matching example PID sheet columns B..G + #)
  summaryCells.push(
    { row: 2, col: 1, value: "#", style: 2 },
    { row: 2, col: 2, value: "Tyre name", style: 2 },
    { row: 2, col: 3, value: "Pro ID (PID2)", style: 2 },
    {
      row: 2,
      col: 4,
      value: order.orderNo ? `WO ${order.orderNo}` : "Order Qty",
      style: 2,
    },
    { row: 2, col: 5, value: "SCAN QTY", style: 2 },
    { row: 2, col: 6, value: "BALANCE", style: 2 },
    { row: 2, col: 7, value: order.orderName || "Status", style: 2 }
  );

  itemSheetsMeta.forEach((meta, i) => {
    const r = 3 + i;
    const sheetRef = quoteSheetRef(meta.sheetName);
    const scanned = meta.pidScans.length;
    const bal = scanned - meta.item.qty;
    const isDone = meta.item.qty > 0 && scanned >= meta.item.qty;

    summaryCells.push(
      { row: r, col: 1, value: meta.num, style: 5 },
      { row: r, col: 2, value: meta.item.tyreName, style: 4 },
      { row: r, col: 3, value: meta.item.pid2, style: 5 },
      { row: r, col: 4, value: meta.item.qty, style: 6 },
      {
        row: r,
        col: 5,
        value: { f: `${sheetRef}!$D$1`, v: scanned },
        style: 6,
      },
      {
        row: r,
        col: 6,
        value: { f: `${sheetRef}!$C$1`, v: bal },
        style: bal === 0 ? 7 : 8,
      },
      {
        row: r,
        col: 7,
        value: {
          f: `IF(F${r}=0,"COMPLETE","PENDING")`,
          v: isDone ? "COMPLETE" : "PENDING",
        },
        style: isDone ? 7 : 8,
      }
    );
  });

  const lastItemRow = 2 + itemSheetsMeta.length;
  const totalRow = lastItemRow + 1;
  summaryCells.push(
    { row: totalRow, col: 1, value: "", style: 10 },
    { row: totalRow, col: 2, value: "TOTAL", style: 10 },
    { row: totalRow, col: 3, value: `${itemSheetsMeta.length} PIDs`, style: 10 },
    {
      row: totalRow,
      col: 4,
      value:
        itemSheetsMeta.length > 0
          ? { f: `SUM(D3:D${lastItemRow})`, v: totalOrderQty }
          : 0,
      style: 10,
    },
    {
      row: totalRow,
      col: 5,
      value:
        itemSheetsMeta.length > 0
          ? { f: `SUM(E3:E${lastItemRow})`, v: totalScanQty }
          : 0,
      style: 10,
    },
    {
      row: totalRow,
      col: 6,
      value:
        itemSheetsMeta.length > 0
          ? { f: `SUM(F3:F${lastItemRow})`, v: totalBalance }
          : 0,
      style: 10,
    },
    {
      row: totalRow,
      col: 7,
      value: {
        f: `IF(F${totalRow}=0,"COMPLETE","PENDING")`,
        v: orderComplete ? "COMPLETE" : "PENDING",
      },
      style: orderComplete ? 7 : 8,
    }
  );

  const summarySheet: SheetSpec = {
    name: "PID",
    cells: summaryCells,
    colWidths: [6, 48, 16, 18, 14, 14, 28],
    merges: ["A1:F1"],
    rowHeights: { 1: 26, 2: 24 },
    freezeRow: 2,
  };

  // Individual PID sheets (1..N)
  const pidSheets: SheetSpec[] = itemSheetsMeta.map((meta) => {
    const { item, pidScans } = meta;
    const scanned = pidScans.length;
    const balance = scanned - item.qty;
    const isComplete = item.qty > 0 && scanned >= item.qty;
    const lastScanRow = Math.max(513, 13 + scanned);

    const cells: SheetCell[] = [
      // Row 1 & 2 top control block (matching example sheet structure)
      { row: 1, col: 2, value: "තව අවශ්‍යය ගණන (Balance)", style: 9 },
      { row: 1, col: 3, value: { f: "D1-C11", v: balance }, style: balance === 0 ? 7 : 8 },
      {
        row: 1,
        col: 4,
        value: { f: `COUNTA(C14:C${lastScanRow})`, v: scanned },
        style: 6,
      },
      { row: 2, col: 2, value: "Status", style: 9 },
      {
        row: 2,
        col: 3,
        value: { f: 'IF(C1=0,"OK","PENDING")', v: isComplete ? "OK" : "PENDING" },
        style: isComplete ? 7 : 8,
      },
      { row: 2, col: 4, value: item.pid2, style: 1 },

      // Row 4-6 company & doc header
      {
        row: 4,
        col: 2,
        value: "Sundaram Lanka Tyres Ltd\nSUN-TWS",
        style: 3,
      },
      { row: 4, col: 5, value: "Doc No.", style: 9 },
      { row: 4, col: 6, value: "QSM 07/QSP-04/PL-01/FO-03", style: 4 },
      { row: 5, col: 5, value: "Exported", style: 9 },
      {
        row: 5,
        col: 6,
        value: formatSriLankaDateTime(new Date().toISOString()),
        style: 4,
      },
      { row: 6, col: 5, value: "Sheet", style: 9 },
      { row: 6, col: 6, value: `${meta.num} of ${itemSheetsMeta.length}`, style: 4 },

      // Row 9-11 order & tyre info
      { row: 9, col: 2, value: "Customer / Order:", style: 9 },
      { row: 9, col: 3, value: order.orderName || "-", style: 4 },
      { row: 9, col: 4, value: "PID2:", style: 9 },
      { row: 9, col: 5, value: item.pid2, style: 1 },
      { row: 9, col: 6, value: "Total Scanned:", style: 9 },
      { row: 9, col: 7, value: scanned, style: 6 },

      { row: 10, col: 2, value: "Order No / In.No:", style: 9 },
      { row: 10, col: 3, value: order.orderNo || "-", style: 4 },
      { row: 10, col: 4, value: "Tyre Name:", style: 9 },
      { row: 10, col: 5, value: item.tyreName, style: 4 },

      { row: 11, col: 2, value: "Order Qty:", style: 9 },
      { row: 11, col: 3, value: item.qty, style: 6 },
      { row: 11, col: 4, value: "PDI Status:", style: 9 },
      {
        row: 11,
        col: 5,
        value: isComplete ? "COMPLETE" : "PENDING",
        style: isComplete ? 7 : 8,
      },

      // Row 13 scan table header
      { row: 13, col: 1, value: "#", style: 2 },
      { row: 13, col: 2, value: "Inspection Date", style: 2 },
      { row: 13, col: 3, value: "Serial Number", style: 2 },
      { row: 13, col: 4, value: "Tyre Name", style: 2 },
      { row: 13, col: 5, value: "Appearance Visual", style: 2 },
      { row: 13, col: 6, value: "Grade", style: 2 },
      { row: 13, col: 7, value: "Stencil No", style: 2 },
      { row: 13, col: 8, value: "FGS Status", style: 2 },
      { row: 13, col: 9, value: "Scanned By", style: 2 },
    ];

    pidScans.forEach((scan, idx) => {
      const r = 14 + idx;
      const pidMatches =
        scan.pid2.trim().toUpperCase() === item.pid2.trim().toUpperCase();
      cells.push(
        { row: r, col: 1, value: idx + 1, style: 5 },
        {
          row: r,
          col: 2,
          value: formatSriLankaDateTime(scan.scannedAt),
          style: 4,
        },
        { row: r, col: 3, value: scan.barcode, style: 4 },
        { row: r, col: 4, value: scan.tyreName || item.tyreName, style: 4 },
        {
          row: r,
          col: 5,
          value: pidMatches ? "OK" : "වැරදි ටයර්",
          style: pidMatches ? 7 : 8,
        },
        { row: r, col: 6, value: scan.grade || "-", style: 5 },
        { row: r, col: 7, value: scan.stencilNo || "-", style: 5 },
        {
          row: r,
          col: 8,
          value: scan.inFgs ? "FGS Available" : "Not in FGS",
          style: scan.inFgs ? 7 : 5,
        },
        { row: r, col: 9, value: scan.scannedBy || "-", style: 5 }
      );
    });

    return {
      name: meta.sheetName,
      cells,
      colWidths: [6, 23, 25, 42, 18, 10, 15, 16, 16],
      merges: ["B4:D6", "E10:G10", "F4:G4", "F5:G5", "F6:G6"],
      rowHeights: { 4: 22, 5: 20, 6: 20, 13: 24 },
      freezeRow: 13,
    };
  });

  return buildXlsxWorkbook([summarySheet, ...pidSheets]);
}
