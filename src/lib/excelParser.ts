import * as XLSX from "xlsx";

export interface TyreBalanceRow {
  rowNum: number;
  pid2: string;
  tyreName: string;
  totalProdBalance: number;
  thisMonthProdBalance: number;
  left: number;
  right: number;
  totalReqPcs: number;
  thisMonthReqPcs: number;
  availableStock: number;
}

export interface OrderLineItem extends TyreBalanceRow {
  qty: number;
}

export interface LiveOrder {
  colLetter: string;
  colIndex: number;
  orderQty: number;
  month: string;
  orderNo: string;
  orderName: string;
  itemCount: number;
  totalItemQty: number;
  items: OrderLineItem[];
}

export interface ParsedOrderBalance {
  liveMonth: string;
  sourceUrl: string;
  totalTyres: number;
  totalLiveOrders: number;
  tyres: TyreBalanceRow[];
  orders: LiveOrder[];
}

export function normalizeDropboxDownloadUrl(rawUrl: string): string {
  const url = new URL(rawUrl.trim());
  if (url.hostname.includes("dropbox.com")) {
    url.searchParams.set("dl", "1");
  }
  return url.toString();
}

function toNumber(val: unknown): number {
  if (typeof val === "number") {
    return Number.isFinite(val) ? val : 0;
  }
  if (typeof val === "string") {
    const parsed = Number(val.replace(/,/g, "").trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function toText(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function colIndexToLetter(zeroBasedIndex: number): string {
  let n = zeroBasedIndex + 1;
  let letter = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function findHeaderCol(
  headerRow: unknown[],
  expectedNames: string[],
  fallbackIndex: number
): number {
  const normalizedTargets = expectedNames.map((s) =>
    s.toLowerCase().replace(/\s+/g, " ").trim()
  );
  for (let i = 0; i < headerRow.length; i++) {
    const cell = toText(headerRow[i]).toLowerCase().replace(/\s+/g, " ");
    if (normalizedTargets.includes(cell)) {
      return i;
    }
  }
  return fallbackIndex;
}

export function parseOrderBalanceBuffer(
  buffer: Buffer,
  sourceUrl: string
): ParsedOrderBalance {
  const workbook = XLSX.read(buffer, {
    type: "buffer",
    sheets: ["ORDER BALANCE"],
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
  });

  const sheet = workbook.Sheets["ORDER BALANCE"];
  if (!sheet) {
    throw new Error("'ORDER BALANCE' sheet was not found in the Excel file.");
  }

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    raw: true,
  });

  if (rows.length < 8) {
    throw new Error("'ORDER BALANCE' sheet does not contain expected header rows.");
  }

  const row1 = rows[0] || []; // 1-based Row 1
  const row2 = rows[1] || []; // 1-based Row 2 (Order Qty)
  const row4 = rows[3] || []; // 1-based Row 4 (Month + J4 Live Month)
  const row6 = rows[5] || []; // 1-based Row 6 (Order No)
  const row7 = rows[6] || []; // 1-based Row 7 (Headers & Order Name)

  const colPid2 = findHeaderCol(row7, ["PID2"], 1);
  const colTyreName = findHeaderCol(row7, ["Tyre name"], 6);
  const colTotalProd = findHeaderCol(row7, ["Total production balance"], 7);
  const colThisMonthProd = findHeaderCol(
    row7,
    ["This month Production Balance"],
    9
  );
  const colLeft = findHeaderCol(row7, ["LEFT"], 10);
  const colRight = findHeaderCol(row7, ["RIGHT"], 11);
  const colTotalReq = findHeaderCol(row7, ["TOTAL REQUIREMEN TPCS"], 12);
  const colThisMonthReq = findHeaderCol(
    row7,
    ["THIS MONTH REQUIREMENT PCS"],
    13
  );
  const colAvailStock = findHeaderCol(row7, ["Available stock"], 14);
  const colThisMonthWeight = findHeaderCol(
    row7,
    ["THIS MONTH REQUIREMENT WEIGHT"],
    16
  );

  // Live month sits in Row 4 of the "This month Production Balance" column (J4)
  const liveMonth = toText(row4[colThisMonthProd]) || "Nov";
  const liveMonthLower = liveMonth.toLowerCase();

  // Order columns start immediately after THIS MONTH REQUIREMENT WEIGHT (col R = index 17)
  // and stop before the Ready/Dispatched tracking block (where Row 1 gets populated and Row 2 is a status text/date).
  const orderStartCol = colThisMonthWeight + 1;
  let orderEndCol = Math.max(row7.length, row4.length, row2.length) - 1;

  for (let c = orderStartCol; c <= orderEndCol; c++) {
    const r1Val = toText(row1[c]);
    const r2Val = row2[c];
    if (
      r1Val &&
      (r2Val === "Ready" ||
        r2Val === "Dispatched" ||
        (typeof r2Val === "string" && isNaN(Number(r2Val))) ||
        r2Val instanceof Date)
    ) {
      orderEndCol = c - 1;
      break;
    }
  }

  // Collect all live-month order column metadata
  const liveOrderMeta: Array<{
    colIndex: number;
    colLetter: string;
    orderQty: number;
    month: string;
    orderNo: string;
    orderName: string;
    items: OrderLineItem[];
    totalItemQty: number;
  }> = [];

  for (let c = orderStartCol; c <= orderEndCol; c++) {
    const monthText = toText(row4[c]);
    const orderName = toText(row7[c]);
    if (!monthText || monthText.toLowerCase() !== liveMonthLower || !orderName) {
      continue;
    }
    liveOrderMeta.push({
      colIndex: c,
      colLetter: colIndexToLetter(c),
      orderQty: toNumber(row2[c]),
      month: monthText,
      orderNo: toText(row6[c]),
      orderName,
      items: [],
      totalItemQty: 0,
    });
  }

  // Parse tyre rows from Excel row 8 (index 7) downwards
  const tyres: TyreBalanceRow[] = [];

  for (let r = 7; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;

    const pid2 = toText(row[colPid2]);
    const tyreName = toText(row[colTyreName]);
    if (!pid2 && !tyreName) continue;

    const tyreRow: TyreBalanceRow = {
      rowNum: r + 1,
      pid2,
      tyreName,
      totalProdBalance: toNumber(row[colTotalProd]),
      thisMonthProdBalance: toNumber(row[colThisMonthProd]),
      left: toNumber(row[colLeft]),
      right: toNumber(row[colRight]),
      totalReqPcs: toNumber(row[colTotalReq]),
      thisMonthReqPcs: toNumber(row[colThisMonthReq]),
      availableStock: toNumber(row[colAvailStock]),
    };

    tyres.push(tyreRow);

    for (const order of liveOrderMeta) {
      const rawQty = row[order.colIndex];
      if (typeof rawQty === "boolean") continue;
      const qty = toNumber(rawQty);
      if (qty > 0) {
        order.items.push({
          ...tyreRow,
          qty,
        });
        order.totalItemQty += qty;
      }
    }
  }

  const orders: LiveOrder[] = liveOrderMeta.map((o) => ({
    colLetter: o.colLetter,
    colIndex: o.colIndex,
    orderQty: o.orderQty,
    month: o.month,
    orderNo: o.orderNo,
    orderName: o.orderName,
    itemCount: o.items.length,
    totalItemQty: o.totalItemQty,
    items: o.items,
  }));

  return {
    liveMonth,
    sourceUrl,
    totalTyres: tyres.length,
    totalLiveOrders: orders.length,
    tyres,
    orders,
  };
}
