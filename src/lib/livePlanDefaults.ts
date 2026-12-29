export interface DefaultPressLineSpec {
  lineId: string;
  name: string;
  presses: string[];
}

export const DEFAULT_PRESS_LINES: DefaultPressLineSpec[] = [
  {
    lineId: "line-01",
    name: "Line 01",
    presses: [
      "CP 401-A",
      "CP 401-B",
      "CP 502-A",
      "CP 502-B",
      "CP 402-A",
      "CP 402-B",
      "CP 501-A",
      "CP 501-B",
      "CP 651-A",
      "CP 651-B",
      "CP 1001-A",
      "CP 1001-B",
      "CP 851-A",
      "CP 851-B",
    ],
  },
  {
    lineId: "line-02-pob",
    name: "Line 02-POB",
    presses: ["CP 102", "CP 103", "CP 104", "CP 105", "CP 106"],
  },
  {
    lineId: "line-02-srt",
    name: "Line 02-SRT",
    presses: [
      "CP 303-A",
      "CP 303-B",
      "CP 304-A",
      "CP 304-B",
      "CP 305-A",
      "CP 305-B",
    ],
  },
  {
    lineId: "line-03",
    name: "Line 03",
    presses: [
      "CP 151",
      "CP 152",
      "CP 153",
      "CP 154",
      "CP 155",
      "CP 156",
      "CP 157",
      "CP 158",
      "CP 159",
      "CP 160",
      "CP 161",
      "CP 162",
      "CP 107",
    ],
  },
  {
    lineId: "tlh-line",
    name: "TLH LINE",
    presses: [
      "BLU 1500-A",
      "BLU 1500-B",
      "BLU 1500-C",
      "BLU 1500-D",
      "BLU 1500-E",
      "BLU 1500-F",
      "CP 3000",
    ],
  },
];

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}
