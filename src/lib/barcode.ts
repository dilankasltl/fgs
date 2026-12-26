export function normalizeBarcode(raw: string): string {
  return raw.trim().toUpperCase();
}

/**
 * Extracts PID2 from a scanned barcode by taking everything to the left of
 * the earliest 'L' or 'M' marker (e.g. "P-087308L230706493A" -> "P-087308",
 * "P-010925MZLAJ00532A" -> "P-010925").
 */
export function extractPid2FromBarcode(rawBarcode: string): string {
  const clean = normalizeBarcode(rawBarcode);
  if (clean.length <= 1) return clean;
  const offset = clean.slice(1).search(/[LM]/);
  if (offset >= 0) {
    return clean.slice(0, offset + 1).trim();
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
