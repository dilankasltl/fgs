import yauzl from "yauzl";

export interface TyreBalanceRow {
  rowNum: number;
  pid2: string;
  tyreName: string;
  totalProdBalance: number;
  thisMonthProdBalance: number;
  left: string;
  right: string;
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

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function decodeXmlEntities(text: string): string {
  if (!text.includes("&")) return text;
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRe.exec(xml)) !== null) {
    const body = siMatch[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
    let combined = "";
    tRe.lastIndex = 0;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRe.exec(body)) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function findOrderBalanceSheetPath(
  workbookXml: string,
  relsXml: string
): string {
  const sheetRe = /<sheet\b([^>]*)\/?>/g;
  let targetRid = "";
  let m: RegExpExecArray | null;
  while ((m = sheetRe.exec(workbookXml)) !== null) {
    const attrs = m[1];
    const nameMatch = /\bname="([^"]+)"/.exec(attrs);
    if (
      nameMatch &&
      decodeXmlEntities(nameMatch[1]).trim().toUpperCase() === "ORDER BALANCE"
    ) {
      const ridMatch = /\br:id="([^"]+)"/.exec(attrs);
      if (ridMatch) {
        targetRid = ridMatch[1];
        break;
      }
    }
  }

  if (!targetRid) {
    throw new Error("'ORDER BALANCE' sheet was not found in the Excel file.");
  }

  const relRe = /<Relationship\b([^>]*)\/?>/g;
  while ((m = relRe.exec(relsXml)) !== null) {
    const attrs = m[1];
    const idMatch = /\bId="([^"]+)"/.exec(attrs);
    if (idMatch && idMatch[1] === targetRid) {
      const targetMatch = /\bTarget="([^"]+)"/.exec(attrs);
      if (targetMatch) {
        let target = targetMatch[1].replace(/^\/+/, "");
        if (!target.startsWith("xl/")) {
          target = `xl/${target}`;
        }
        return target;
      }
    }
  }

  throw new Error("Could not resolve worksheet path for 'ORDER BALANCE'.");
}

function readZipEntryText(
  zipfile: yauzl.ZipFile,
  entry: yauzl.Entry
): Promise<string> {
  return new Promise((resolve, reject) => {
    zipfile.openReadStream(entry, (err, stream) => {
      if (err || !stream) return reject(err || new Error("No stream"));
      const chunks: Buffer[] = [];
      stream.on("data", (chunk: Buffer) => chunks.push(chunk));
      stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      stream.on("error", reject);
    });
  });
}

function openZipFromBuffer(buffer: Buffer): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (err, zipfile) => {
      if (err || !zipfile) return reject(err || new Error("Invalid zip"));
      resolve(zipfile);
    });
  });
}

async function loadMetadataEntries(buffer: Buffer): Promise<{
  workbookXml: string;
  relsXml: string;
  sharedStringsXml: string;
}> {
  const zipfile = await openZipFromBuffer(buffer);
  let workbookXml = "";
  let relsXml = "";
  let sharedStringsXml = "";

  return new Promise((resolve, reject) => {
    zipfile.readEntry();
    zipfile.on("entry", async (entry: yauzl.Entry) => {
      const name = entry.fileName;
      try {
        if (name === "xl/workbook.xml") {
          workbookXml = await readZipEntryText(zipfile, entry);
        } else if (name === "xl/_rels/workbook.xml.rels") {
          relsXml = await readZipEntryText(zipfile, entry);
        } else if (name === "xl/sharedStrings.xml") {
          sharedStringsXml = await readZipEntryText(zipfile, entry);
        }
        if (workbookXml && relsXml && sharedStringsXml) {
          zipfile.close();
          resolve({ workbookXml, relsXml, sharedStringsXml });
          return;
        }
        zipfile.readEntry();
      } catch (e) {
        zipfile.close();
        reject(e);
      }
    });
    zipfile.on("end", () => {
      resolve({ workbookXml, relsXml, sharedStringsXml });
    });
    zipfile.on("error", reject);
  });
}

function parseRowCells(
  rowInnerXml: string,
  sharedStrings: string[],
  maxColIndex: number
): Map<number, string | number | boolean | null> {
  const cells = new Map<number, string | number | boolean | null>();
  // Match both <c ...>...</c> and self-closing <c .../>
  const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let m: RegExpExecArray | null;

  while ((m = cellRe.exec(rowInnerXml)) !== null) {
    const attrs = m[1];
    const body = m[2];
    if (!body) continue; // self-closing empty cell

    const refMatch = /\br="([A-Z]+)\d+"/.exec(attrs);
    if (!refMatch) continue;

    const colIdx = colLettersToIndex(refMatch[1]);
    if (colIdx > maxColIndex) {
      // Excel cells are sorted left-to-right within a row
      break;
    }

    const typeMatch = /\bt="([^"]+)"/.exec(attrs);
    const cellType = typeMatch ? typeMatch[1] : "n";

    if (cellType === "inlineStr") {
      const tMatch = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(body);
      if (tMatch) {
        cells.set(colIdx, decodeXmlEntities(tMatch[1]));
      }
      continue;
    }

    const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
    if (!vMatch) continue;
    const rawVal = vMatch[1];

    if (cellType === "s") {
      const idx = parseInt(rawVal, 10);
      cells.set(colIdx, sharedStrings[idx] ?? "");
    } else if (cellType === "b") {
      cells.set(colIdx, rawVal === "1");
    } else if (cellType === "str" || cellType === "e") {
      cells.set(colIdx, decodeXmlEntities(rawVal));
    } else {
      const num = Number(rawVal);
      cells.set(colIdx, Number.isFinite(num) ? num : decodeXmlEntities(rawVal));
    }
  }

  return cells;
}

function findHeaderCol(
  rowMap: Map<number, unknown>,
  expectedNames: string[],
  fallbackIndex: number
): number {
  const normalizedTargets = expectedNames.map((s) =>
    s.toLowerCase().replace(/\s+/g, " ").trim()
  );
  for (const [colIdx, val] of rowMap.entries()) {
    const cell = toText(val).toLowerCase().replace(/\s+/g, " ");
    if (normalizedTargets.includes(cell)) {
      return colIdx;
    }
  }
  return fallbackIndex;
}

export async function parseOrderBalanceBuffer(
  buffer: Buffer,
  sourceUrl: string
): Promise<ParsedOrderBalance> {
  const { workbookXml, relsXml, sharedStringsXml } =
    await loadMetadataEntries(buffer);

  if (!workbookXml || !relsXml) {
    throw new Error("Invalid Excel workbook structure.");
  }

  const sheetPath = findOrderBalanceSheetPath(workbookXml, relsXml);
  const sharedStrings = sharedStringsXml
    ? parseSharedStrings(sharedStringsXml)
    : [];

  const zipfile = await openZipFromBuffer(buffer);

  const headerRows = new Map<
    number,
    Map<number, string | number | boolean | null>
  >();
  let headersFinalized = false;

  let colPid2 = 1;
  let colTyreName = 6;
  let colTotalProd = 7;
  let colThisMonthProd = 9;
  let colLeft = 10;
  let colRight = 11;
  let colTotalReq = 12;
  let colThisMonthReq = 13;
  let colAvailStock = 14;
  let colThisMonthWeight = 16;

  let liveMonth = "Nov";
  let orderEndCol = 300;
  let liveOrderMeta: Array<{
    colIndex: number;
    colLetter: string;
    orderQty: number;
    month: string;
    orderNo: string;
    orderName: string;
    items: OrderLineItem[];
    totalItemQty: number;
  }> = [];

  const tyres: TyreBalanceRow[] = [];

  function finalizeHeaders() {
    if (headersFinalized) return;
    headersFinalized = true;

    const row1 = headerRows.get(1) || new Map();
    const row2 = headerRows.get(2) || new Map();
    const row4 = headerRows.get(4) || new Map();
    const row6 = headerRows.get(6) || new Map();
    const row7 = headerRows.get(7) || new Map();

    colPid2 = findHeaderCol(row7, ["PID2"], 1);
    colTyreName = findHeaderCol(row7, ["Tyre name"], 6);
    colTotalProd = findHeaderCol(row7, ["Total production balance"], 7);
    colThisMonthProd = findHeaderCol(
      row7,
      ["This month Production Balance"],
      9
    );
    colLeft = findHeaderCol(row7, ["LEFT"], 10);
    colRight = findHeaderCol(row7, ["RIGHT"], 11);
    colTotalReq = findHeaderCol(row7, ["TOTAL REQUIREMEN TPCS"], 12);
    colThisMonthReq = findHeaderCol(row7, ["THIS MONTH REQUIREMENT PCS"], 13);
    colAvailStock = findHeaderCol(row7, ["Available stock"], 14);
    colThisMonthWeight = findHeaderCol(
      row7,
      ["THIS MONTH REQUIREMENT WEIGHT"],
      16
    );

    liveMonth = toText(row4.get(colThisMonthProd)) || "Nov";
    const liveMonthLower = liveMonth.toLowerCase();

    const orderStartCol = colThisMonthWeight + 1;
    let maxHeaderCol = 0;
    for (const r of [row1, row2, row4, row6, row7]) {
      for (const k of r.keys()) {
        if (k > maxHeaderCol) maxHeaderCol = k;
      }
    }
    orderEndCol = maxHeaderCol;

    for (let c = orderStartCol; c <= maxHeaderCol; c++) {
      const r1Val = toText(row1.get(c));
      const r2Val = row2.get(c);
      if (
        r1Val &&
        (r2Val === "Ready" ||
          r2Val === "Dispatched" ||
          (typeof r2Val === "string" && isNaN(Number(r2Val))))
      ) {
        orderEndCol = c - 1;
        break;
      }
    }

    liveOrderMeta = [];
    for (let c = orderStartCol; c <= orderEndCol; c++) {
      const monthText = toText(row4.get(c));
      const orderName = toText(row7.get(c));
      if (!monthText || monthText.toLowerCase() !== liveMonthLower || !orderName) {
        continue;
      }
      liveOrderMeta.push({
        colIndex: c,
        colLetter: colIndexToLetter(c),
        orderQty: toNumber(row2.get(c)),
        month: monthText,
        orderNo: toText(row6.get(c)),
        orderName,
        items: [],
        totalItemQty: 0,
      });
    }
  }

  function processRowXml(rowNum: number, rowInnerXml: string) {
    if (rowNum <= 7) {
      headerRows.set(rowNum, parseRowCells(rowInnerXml, sharedStrings, 350));
      return;
    }

    if (!headersFinalized) {
      finalizeHeaders();
    }

    const rowMap = parseRowCells(rowInnerXml, sharedStrings, orderEndCol);
    const pid2 = toText(rowMap.get(colPid2));
    const tyreName = toText(rowMap.get(colTyreName));
    if (!pid2 && !tyreName) return;

    const tyreRow: TyreBalanceRow = {
      rowNum,
      pid2,
      tyreName,
      totalProdBalance: toNumber(rowMap.get(colTotalProd)),
      thisMonthProdBalance: toNumber(rowMap.get(colThisMonthProd)),
      left: toText(rowMap.get(colLeft)) || "-",
      right: toText(rowMap.get(colRight)) || "-",
      totalReqPcs: toNumber(rowMap.get(colTotalReq)),
      thisMonthReqPcs: toNumber(rowMap.get(colThisMonthReq)),
      availableStock: toNumber(rowMap.get(colAvailStock)),
    };

    tyres.push(tyreRow);

    for (const order of liveOrderMeta) {
      const rawQty = rowMap.get(order.colIndex);
      if (rawQty === undefined || rawQty === null || typeof rawQty === "boolean") {
        continue;
      }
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

  await new Promise<void>((resolve, reject) => {
    let found = false;
    zipfile.readEntry();
    zipfile.on("entry", (entry: yauzl.Entry) => {
      if (entry.fileName !== sheetPath) {
        zipfile.readEntry();
        return;
      }
      found = true;
      zipfile.openReadStream(entry, (err, stream) => {
        if (err || !stream) {
          zipfile.close();
          return reject(err || new Error("Cannot stream worksheet"));
        }

        let remainder = "";
        stream.setEncoding("utf8");

        stream.on("data", (chunk: string) => {
          const text = remainder + chunk;
          let pos = 0;

          while (true) {
            const rowStart = text.indexOf("<row ", pos);
            if (rowStart === -1) {
              // Keep tail in case "<row " spans chunk boundary
              const safeTailStart = Math.max(pos, text.length - 16);
              remainder = text.slice(safeTailStart);
              break;
            }

            const tagEnd = text.indexOf(">", rowStart);
            if (tagEnd === -1) {
              remainder = text.slice(rowStart);
              break;
            }

            // Self-closing empty <row .../>
            if (text[tagEnd - 1] === "/") {
              pos = tagEnd + 1;
              continue;
            }

            const rowClose = text.indexOf("</row>", tagEnd + 1);
            if (rowClose === -1) {
              remainder = text.slice(rowStart);
              break;
            }

            const openTag = text.slice(rowStart, tagEnd);
            const rMatch = /\br="(\d+)"/.exec(openTag);
            if (rMatch) {
              const rowNum = parseInt(rMatch[1], 10);
              const inner = text.slice(tagEnd + 1, rowClose);
              processRowXml(rowNum, inner);
            }

            pos = rowClose + 6;
          }
        });

        stream.on("end", () => {
          if (!headersFinalized) finalizeHeaders();
          zipfile.close();
          resolve();
        });

        stream.on("error", (e) => {
          zipfile.close();
          reject(e);
        });
      });
    });

    zipfile.on("end", () => {
      if (!found) {
        reject(new Error(`Worksheet entry ${sheetPath} not found in archive.`));
      }
    });
    zipfile.on("error", reject);
  });

  if (tyres.length === 0 && liveOrderMeta.length === 0) {
    throw new Error("'ORDER BALANCE' sheet did not contain expected data rows.");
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
