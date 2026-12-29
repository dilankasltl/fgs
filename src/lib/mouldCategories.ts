export interface MouldDefaults {
  mouldSize: string;
  mouldsAvailable: number;
  perDayOutput: number;
}

export const SRT_MOULD_DEFAULTS: MouldDefaults[] = [
  { mouldSize: "10.00-20 NITRO", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "10.00-20 NUMA", mouldsAvailable: 1, perDayOutput: 2.5 },
  { mouldSize: "12.00-20 NITRO", mouldsAvailable: 1, perDayOutput: 2.5 },
  { mouldSize: "12.00-20 NUMA", mouldsAvailable: 1, perDayOutput: 2.5 },
  { mouldSize: "12.00-20 SM", mouldsAvailable: 1, perDayOutput: 2.5 },
  { mouldSize: "140/55-9 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "140/55-9 PRIME", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "15x41/2-8 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "15x41/2-8 PRIME", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "16x6-8 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "16x6-8 PRIME", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "18x7-8 NUMA", mouldsAvailable: 3, perDayOutput: 4 },
  { mouldSize: "18x7-8 PRIME", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "18x7-8 PRIME(TSP)", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "2.50-15 NITRO", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "2.50-15 NUMA", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "2.50-15 PRIME", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "200/50-10 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "200/50-10 PRIME", mouldsAvailable: 3, perDayOutput: 4 },
  { mouldSize: "21x8-9 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "21x8-9 PRIME", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "23x10-12 NUMA", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "23x10-12 PRIME", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "23x9-10 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "23x9-10 PRIME", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "27x10-12 NUMA", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "27x10-12 PRIME", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "28x12.5-15 NUMA", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "28x12.5-15 PRIME", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "3.00-15 NITRO", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "3.00-15 NUMA", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "3.00-15 PRIME", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "3.00-4 RIB", mouldsAvailable: 1, perDayOutput: 16 },
  { mouldSize: "3.50-5 NUMA", mouldsAvailable: 1, perDayOutput: 16 },
  { mouldSize: "31x10x16 R4", mouldsAvailable: 2, perDayOutput: 3.5 },
  { mouldSize: "31x10x16 SM", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "31x9x16 R4", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "33x12x20 R4", mouldsAvailable: 2, perDayOutput: 3.5 },
  { mouldSize: "33x12x20 SM", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "33x12x20 ND", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "355/65-15 NUMA", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "36x14x20 R4", mouldsAvailable: 2, perDayOutput: 2 },
  { mouldSize: "4.00-4 NUMA", mouldsAvailable: 1, perDayOutput: 5 },
  { mouldSize: "36x12x20 SM", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "4.00-8 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "4.00-8 RIB", mouldsAvailable: 1, perDayOutput: 8 },
  { mouldSize: "400/60-15 NUMA", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "40x14 RIB", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "40x14 SM", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "5.00-8 NITRO", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "5.00-8 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "5.00-8 PRIME", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "5.00-8 YLUG", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "6.00-9 NITRO", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "6.00-9 NUMA", mouldsAvailable: 3, perDayOutput: 4 },
  { mouldSize: "6.00-9 PRIME", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "6.00-9 YLUG", mouldsAvailable: 3, perDayOutput: 4 },
  { mouldSize: "6.50-10 NITRO", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "6.50-10 NUMA", mouldsAvailable: 4, perDayOutput: 3.5 },
  { mouldSize: "6.50-10 PRIME", mouldsAvailable: 2, perDayOutput: 3.5 },
  { mouldSize: "6.50-10 YLUG", mouldsAvailable: 3, perDayOutput: 4 },
  { mouldSize: "7.00-12 NITRO", mouldsAvailable: 3, perDayOutput: 3.5 },
  { mouldSize: "7.00-12 NUMA", mouldsAvailable: 5, perDayOutput: 3.5 },
  { mouldSize: "7.00-12 PRIME", mouldsAvailable: 2, perDayOutput: 3.5 },
  { mouldSize: "7.00-12 YLUG", mouldsAvailable: 3, perDayOutput: 4 },
  { mouldSize: "7.00-15 NITRO", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "7.00-15 NUMA", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "7.00-15 PRIME", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "7.50-10 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "7.50-15 NUMA", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "8.15-15 NITRO", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "8.15-15 NUMA", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "8.15-15 PRIME", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "8.15-15 YLUG", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "8.25-15 NITRO", mouldsAvailable: 2, perDayOutput: 3.5 },
  { mouldSize: "8.25-15 NUMA", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "8.25-15 PRIME", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "9.00-20 NUMA", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "27x10-12 R4", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "15x41/2-8 DTT", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "18x7-8 DTT", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "23x9-10 DTT", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "27x10-12 DTT", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "2.50-15 SUPERGRIP", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "3.00-15 SUPERGRIP", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "5.00-8 SUPERGRIP", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "6.00-9 SUPERGRIP", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "6.50-10 SUPERGRIP", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "7.00-12 SUPERGRIP", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "8.15-15 SUPERGRIP", mouldsAvailable: 2, perDayOutput: 4 },
  { mouldSize: "8.25-15 SUPERGRIP", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "6.00-9 NUMANEO", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "31x10x16 ND", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "27x10-12 SM", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "5.70-12 R4", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "7.00-12 TALON", mouldsAvailable: 2, perDayOutput: 3.5 },
  { mouldSize: "8.15-15 TALON", mouldsAvailable: 3, perDayOutput: 3.5 },
  { mouldSize: "6.50-10 TALON", mouldsAvailable: 2, perDayOutput: 3.5 },
  { mouldSize: "8.25-15 TALON", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "10.00-20 SM", mouldsAvailable: 2, perDayOutput: 2.5 },
  { mouldSize: "9.00-20 TALON", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "10.00-20 TALON", mouldsAvailable: 2, perDayOutput: 2 },
  { mouldSize: "6.50-16 SM", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "355/65-15 TALON", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "28x12.5-15 TALON", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "12.00-20 TALON", mouldsAvailable: 1, perDayOutput: 2.5 },
  { mouldSize: "12.00-24 NUMA", mouldsAvailable: 0, perDayOutput: 2 },
  { mouldSize: "14.00-24 NUMA", mouldsAvailable: 0, perDayOutput: 2 },
  { mouldSize: "14.00-25 NUMA", mouldsAvailable: 0, perDayOutput: 2 },
  { mouldSize: "13.00-24 TLH", mouldsAvailable: 1, perDayOutput: 1.5 },
  { mouldSize: "16.00-25 SUPERSOLID", mouldsAvailable: 0, perDayOutput: 2 },
  { mouldSize: "23x9-10 TALON", mouldsAvailable: 2, perDayOutput: 3.5 },
  { mouldSize: "14.00-24 TLH", mouldsAvailable: 1, perDayOutput: 1.5 },
  { mouldSize: "7.50-16 TALON", mouldsAvailable: 1, perDayOutput: 3 },
  { mouldSize: "6.00-9 TALON", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "2.50-15 TALON", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "33X12X20R4(D230)", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "33X12X20ND(D231)", mouldsAvailable: 2, perDayOutput: 2 },
  { mouldSize: "30X10X16R4(D230)", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "30X10X16ND(D231)", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "13.00-28 DIRECTIONAL", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "13.00-28 ND", mouldsAvailable: 2, perDayOutput: 2 },
  { mouldSize: "14.00-28 ND", mouldsAvailable: 4, perDayOutput: 2 },
  { mouldSize: "14.00-28 DIRECTIONAL", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "5.00-8 RIB", mouldsAvailable: 1, perDayOutput: 2 },
  { mouldSize: "36x12x20 SM/ND", mouldsAvailable: 1, perDayOutput: 2.5 },
  { mouldSize: "13.00-24 ND", mouldsAvailable: 1, perDayOutput: 1.5 },
  { mouldSize: "15x41/2-8 SM", mouldsAvailable: 1, perDayOutput: 2.5 },
  { mouldSize: "15x41/2-8 TALONPRIME", mouldsAvailable: 1, perDayOutput: 3.5 },
  { mouldSize: "21x8-9 DTT", mouldsAvailable: 1, perDayOutput: 4 },
  { mouldSize: "20.5X25SM", mouldsAvailable: 1, perDayOutput: 1 },
  { mouldSize: "23.5X25SM", mouldsAvailable: 1, perDayOutput: 1 },
  { mouldSize: "26.5X25SM", mouldsAvailable: 1, perDayOutput: 1 },
];

export const SRT_MOULD_LIST = SRT_MOULD_DEFAULTS.map((d) => d.mouldSize);

const SRT_DEFAULTS_MAP = new Map<string, MouldDefaults>();
for (const entry of SRT_MOULD_DEFAULTS) {
  SRT_DEFAULTS_MAP.set(entry.mouldSize.trim().toUpperCase(), entry);
}

export function isSrtMould(mouldSize: string): boolean {
  return SRT_DEFAULTS_MAP.has(mouldSize.trim().toUpperCase());
}

export function getDefaultMouldConfig(mouldSize: string): {
  mouldsAvailable: number;
  perDayOutput: number;
} {
  const match = SRT_DEFAULTS_MAP.get(mouldSize.trim().toUpperCase());
  if (!match) {
    return { mouldsAvailable: 0, perDayOutput: 0 };
  }
  return {
    mouldsAvailable: match.mouldsAvailable,
    perDayOutput: match.perDayOutput,
  };
}

export interface PobMouldGroupDefaults {
  groupKey: string;
  originalMould: string;
  mouldsAvailable: number;
  perDayOutput: number;
  sizes: string[];
}

export const POB_MOULD_DEFAULTS: PobMouldGroupDefaults[] = [
  {
    "groupKey": "POB:81/2X4X4SM",
    "originalMould": "81/2X4X4SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "81/2X4X4SM"
    ]
  },
  {
    "groupKey": "POB:9X5X5ML",
    "originalMould": "9X5X5ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "9X5X5ML"
    ]
  },
  {
    "groupKey": "POB:9X5X5SM",
    "originalMould": "9X5X5SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "9X5X5SM"
    ]
  },
  {
    "groupKey": "POB:101/2X5X61/2SM",
    "originalMould": "267x127x165SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "101/2X5X61/2SM",
      "101/2X6X61/2SM",
      "101/2X7X61/2SM"
    ]
  },
  {
    "groupKey": "POB:10X3X61/4SM",
    "originalMould": "10X3X61/4SM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "10X3X61/4SM"
    ]
  },
  {
    "groupKey": "POB:10X4X61/2ML",
    "originalMould": "10X4X61/2ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "10X4X61/2ML"
    ]
  },
  {
    "groupKey": "POB:10X4X61/2SM",
    "originalMould": "10X4X61/2SM",
    "mouldsAvailable": 3,
    "perDayOutput": 7,
    "sizes": [
      "10X4X61/2SM",
      "10X43/4X61/2SM",
      "10X5X61/2SM"
    ]
  },
  {
    "groupKey": "POB:10X5X61/2ML",
    "originalMould": "10X5X61/2ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "10X5X61/2ML"
    ]
  },
  {
    "groupKey": "POB:10X4X61/4SM",
    "originalMould": "10X4X61/4SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "10X4X61/4SM",
      "10X5X61/4SM",
      "10X6X61/4SM"
    ]
  },
  {
    "groupKey": "POB:12X6X61/2SM",
    "originalMould": "12X6X61/2SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "12X6X61/2SM"
    ]
  },
  {
    "groupKey": "POB:12X41/2X8SM",
    "originalMould": "300X90X203SM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "12X41/2X8SM",
      "12X5X8SM",
      "12X51/2X8SM",
      "300X90X203SM",
      "300X100X203SM",
      "300X120X203SM",
      "12X61/2X8SM"
    ]
  },
  {
    "groupKey": "POB:131/2X41/2X8ML",
    "originalMould": "131/2X41/2X8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "131/2X41/2X8ML"
    ]
  },
  {
    "groupKey": "POB:131/2X41/2X8SM",
    "originalMould": "131/2X41/2X8SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "131/2X41/2X8SM",
      "131/2X5X8SM",
      "131/2X51/2X8SM"
    ]
  },
  {
    "groupKey": "POB:131/2X51/2X8ML",
    "originalMould": "131/2X51/2X8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "131/2X51/2X8ML"
    ]
  },
  {
    "groupKey": "POB:13X3X8SM",
    "originalMould": "13X3X8SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "13X3X8SM",
      "13X31/2X8SM",
      "13X41/2X8SM",
      "13X5X8SM",
      "13X51/2X8SM",
      "330X120X220SM"
    ]
  },
  {
    "groupKey": "POB:13X31/2X8ML",
    "originalMould": "13X31/2X8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "13X31/2X8ML",
      "13X41/2X8ML",
      "13X51/2X8ML"
    ]
  },
  {
    "groupKey": "POB:13X5X8ML",
    "originalMould": "13X5X8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "13X5X8ML"
    ]
  },
  {
    "groupKey": "POB:14X41/2X8ML",
    "originalMould": "14X41/2X8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X41/2X8ML"
    ]
  },
  {
    "groupKey": "POB:14X41/2X8SM",
    "originalMould": "14X41/2X8SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X41/2X8SM"
    ]
  },
  {
    "groupKey": "POB:14X5X10ML",
    "originalMould": "14X5X10ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X5X10ML"
    ]
  },
  {
    "groupKey": "POB:14X5X10SM",
    "originalMould": "14X5X10SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X5X10SM"
    ]
  },
  {
    "groupKey": "POB:151/2X5X10ML",
    "originalMould": "151/2X5X10ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "151/2X5X10ML"
    ]
  },
  {
    "groupKey": "POB:151/2X5X10SM",
    "originalMould": "151/2X5X10SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "151/2X5X10SM",
      "151/2X6X10SM"
    ]
  },
  {
    "groupKey": "POB:15X5X111/4ML",
    "originalMould": "15X5X111/4ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "15X5X111/4ML"
    ]
  },
  {
    "groupKey": "POB:15X5X111/4SM",
    "originalMould": "15X5X111/4SM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "15X5X111/4SM",
      "15X6X111/4SM",
      "15X7X111/4SM",
      "15X8X111/4SM",
      "380X165X246SM",
      "380X145X246SM"
    ]
  },
  {
    "groupKey": "POB:15X6X111/4ML",
    "originalMould": "15X6X111/4ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "15X6X111/4ML"
    ]
  },
  {
    "groupKey": "POB:161/4X5X111/4SM",
    "originalMould": "161/4X5X111/4SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X5X111/4SM",
      "161/4x7x111/4SM"
    ]
  },
  {
    "groupKey": "POB:161/4X6X111/4SM",
    "originalMould": "161/4X6X111/4SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X6X111/4SM"
    ]
  },
  {
    "groupKey": "POB:161/4X6X111/4ML",
    "originalMould": "161/4X6X111/4ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X6X111/4ML",
      "161/4X7X111/4ML"
    ]
  },
  {
    "groupKey": "POB:16X5X101/2ML",
    "originalMould": "16X5X101/2ML",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "16X5X101/2ML",
      "161/4X5X111/4ML"
    ]
  },
  {
    "groupKey": "POB:16X5X101/2SM",
    "originalMould": "16X5X101/2SM",
    "mouldsAvailable": 5,
    "perDayOutput": 7,
    "sizes": [
      "16X5X101/2SM"
    ]
  },
  {
    "groupKey": "POB:16X6X101/2SM",
    "originalMould": "16X6X101/2SM",
    "mouldsAvailable": 7,
    "perDayOutput": 7,
    "sizes": [
      "16X6X101/2SM"
    ]
  },
  {
    "groupKey": "POB:16X6X111/4SM",
    "originalMould": "16X6X111/4SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16X6X111/4SM"
    ]
  },
  {
    "groupKey": "POB:16X7X101/2SM",
    "originalMould": "16x7x101/2SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16x7x101/2SM"
    ]
  },
  {
    "groupKey": "POB:16X6X101/2ML",
    "originalMould": "16X6X101/2ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16X6X101/2ML",
      "16x7x101/2ML"
    ]
  },
  {
    "groupKey": "POB:17X5X121/8ML",
    "originalMould": "17X5X121/8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "17X5X121/8ML",
      "17X6X121/8ML"
    ]
  },
  {
    "groupKey": "POB:17X5X121/8SM",
    "originalMould": "17X5X121/8SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "17X5X121/8SM",
      "17X6X121/8SM"
    ]
  },
  {
    "groupKey": "POB:18X5X121/8ML",
    "originalMould": "18X5X121/8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X5X121/8ML"
    ]
  },
  {
    "groupKey": "POB:18X5X121/8SM",
    "originalMould": "18X5X121/8SM",
    "mouldsAvailable": 4,
    "perDayOutput": 7,
    "sizes": [
      "18X5X121/8SM",
      "18X6X121/8SM",
      "18X7X121/8SM",
      "18X8X121/8SM"
    ]
  },
  {
    "groupKey": "POB:18X9X121/8SM",
    "originalMould": "18X5X121/8SM",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "18X9X121/8SM"
    ]
  },
  {
    "groupKey": "POB:18X6X121/8ML",
    "originalMould": "18X6X121/8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X6X121/8ML"
    ]
  },
  {
    "groupKey": "POB:18X7X121/8ML",
    "originalMould": "18X7X121/8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X7X121/8ML"
    ]
  },
  {
    "groupKey": "POB:18X8X121/8ML",
    "originalMould": "18X8X121/8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X8X121/8ML"
    ]
  },
  {
    "groupKey": "POB:18X9X121/8ML",
    "originalMould": "18X9X121/8ML",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "18X9X121/8ML"
    ]
  },
  {
    "groupKey": "POB:20X8X16ML",
    "originalMould": "20X8X16ML",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "20X8X16ML",
      "20X9X16ML"
    ]
  },
  {
    "groupKey": "POB:20X8X16SM",
    "originalMould": "20X8X16SM",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "20X8X16SM",
      "20X9X16SM"
    ]
  },
  {
    "groupKey": "POB:21X6X15SM",
    "originalMould": "21X6X15SM",
    "mouldsAvailable": 4,
    "perDayOutput": 7,
    "sizes": [
      "21X6X15SM",
      "21X7X15SM"
    ]
  },
  {
    "groupKey": "POB:21X8X15SM",
    "originalMould": "21X8X15SM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "21X8X15SM",
      "21X9X15SM"
    ]
  },
  {
    "groupKey": "POB:21X6X15ML",
    "originalMould": "21X6X15ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "21X6X15ML"
    ]
  },
  {
    "groupKey": "POB:21X7X15ML",
    "originalMould": "21X7X15ML",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "21X7X15ML"
    ]
  },
  {
    "groupKey": "POB:21X8X15ML",
    "originalMould": "21X8X15ML",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "21X8X15ML"
    ]
  },
  {
    "groupKey": "POB:21X9X15ML",
    "originalMould": "21X9X15ML",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "21X9X15ML"
    ]
  },
  {
    "groupKey": "POB:22X8X16SM",
    "originalMould": "22X8X16SM",
    "mouldsAvailable": 2,
    "perDayOutput": 6,
    "sizes": [
      "22X8X16SM",
      "22X9X16SM"
    ]
  },
  {
    "groupKey": "POB:22X10X16ML",
    "originalMould": "22X10X16ML",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "22X10X16ML"
    ]
  },
  {
    "groupKey": "POB:22X10X16SM",
    "originalMould": "22X10X16SM",
    "mouldsAvailable": 2,
    "perDayOutput": 4,
    "sizes": [
      "22X10X16SM",
      "22X10X16 1/2SM",
      "22X12X16SM",
      "22X12X173/4SM",
      "22X14X16SM",
      "22X16X16SM"
    ]
  },
  {
    "groupKey": "POB:22X12X173/4ML",
    "originalMould": "22X12X173/4ML",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "22X12X173/4ML",
      "22X12X16ML",
      "22X14X16ML"
    ]
  },
  {
    "groupKey": "POB:22X8X16ML",
    "originalMould": "22X8X16ML",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "22X8X16ML"
    ]
  },
  {
    "groupKey": "POB:22X9X16ML",
    "originalMould": "22X9X16ML",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "22X9X16ML"
    ]
  },
  {
    "groupKey": "POB:28X10X22SM",
    "originalMould": "28X10X22SM",
    "mouldsAvailable": 2,
    "perDayOutput": 4,
    "sizes": [
      "28X10X22SM",
      "28X12X22SM",
      "28x14x22SM",
      "28X16X22SM"
    ]
  },
  {
    "groupKey": "POB:28X12X22ML",
    "originalMould": "28X12X22ML",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "28X12X22ML"
    ]
  },
  {
    "groupKey": "POB:28X14X22ML",
    "originalMould": "28x14x22ML",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "28x14x22ML",
      "28X15X22ML"
    ]
  },
  {
    "groupKey": "POB:36X10X30SM",
    "originalMould": "920x250x670SM",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "36X10X30SM",
      "36X12X30SM",
      "36X14X30SM",
      "36X20X30SM",
      "920x250x670SM",
      "920x400x670SM"
    ]
  },
  {
    "groupKey": "POB:40X12X30SM",
    "originalMould": "40X10X30SM",
    "mouldsAvailable": 1,
    "perDayOutput": 2,
    "sizes": [
      "40X12X30SM",
      "40X14X30SM",
      "40X16X30SM",
      "40X20X30SM"
    ]
  },
  {
    "groupKey": "POB:125X50X75SM",
    "originalMould": "125X50X75SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "125X50X75SM"
    ]
  },
  {
    "groupKey": "POB:150X50X100SM",
    "originalMould": "150X50X100SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "150X50X100SM",
      "150X75X100SM",
      "150X130X100SM"
    ]
  },
  {
    "groupKey": "POB:170X75X100SM",
    "originalMould": "170X75X100SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "170X75X100SM"
    ]
  },
  {
    "groupKey": "POB:175X50X125SM",
    "originalMould": "175X50X125SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "175X50X125SM"
    ]
  },
  {
    "groupKey": "POB:180X50X120SM",
    "originalMould": "180X50X120SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "180X50X120SM",
      "180X75X120SM"
    ]
  },
  {
    "groupKey": "POB:200X50X140SM",
    "originalMould": "200X50X140SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "200X50X140SM",
      "200X75X140SM"
    ]
  },
  {
    "groupKey": "POB:200X90X150SM",
    "originalMould": "200X90X150SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "200X90X150SM"
    ]
  },
  {
    "groupKey": "POB:200X75X100SM",
    "originalMould": "200X75X100SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "200X75X100SM",
      "200X75X105SM",
      "200X85X105SM",
      "200X120X105SM",
      "200X130X105SM"
    ]
  },
  {
    "groupKey": "POB:230X50X170SM",
    "originalMould": "230X50X170SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "230X50X170SM",
      "230X75X170SM",
      "230X85X170SM",
      "230X75X120SM",
      "230X85X120SM"
    ]
  },
  {
    "groupKey": "POB:250X50X190SM",
    "originalMould": "250X50X190SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "250X50X190SM",
      "250X60X190SM",
      "250X70X190SM",
      "250X85X190SM",
      "250X100X190SM"
    ]
  },
  {
    "groupKey": "POB:250X75X140SM",
    "originalMould": "250X75X140SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "250X75X140SM",
      "250X100X140SM",
      "250X130X140SM"
    ]
  },
  {
    "groupKey": "POB:250X80X170SM",
    "originalMould": "250X80X170SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "250X80X170SM",
      "250X90X170SM",
      "250X100X170SM",
      "250X105X170SM"
    ]
  },
  {
    "groupKey": "POB:250X90X150SM",
    "originalMould": "250X90X150SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "250X90X150SM"
    ]
  },
  {
    "groupKey": "POB:254X90X145SM",
    "originalMould": "254X90X145SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "254X90X145SM"
    ]
  },
  {
    "groupKey": "POB:255X120X169SM",
    "originalMould": "254X90X145SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "255X120X169SM"
    ]
  },
  {
    "groupKey": "POB:260X60X170SM",
    "originalMould": "260X60X170SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "260X60X170SM",
      "260X85X170SM",
      "260X105X170SM",
      "260X130X170SM"
    ]
  },
  {
    "groupKey": "POB:265X85X190SM",
    "originalMould": "265X85X190SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "265X85X190SM"
    ]
  },
  {
    "groupKey": "POB:265X160X160SM",
    "originalMould": "267X127X165SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "265X160X160SM"
    ]
  },
  {
    "groupKey": "POB:285X75X220SM",
    "originalMould": "285X75X220SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "285X75X220SM",
      "285X100X203SM"
    ]
  },
  {
    "groupKey": "POB:305X135X165SM",
    "originalMould": "305X135X165SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "305X135X165SM"
    ]
  },
  {
    "groupKey": "POB:310X60X220SM",
    "originalMould": "310X60X220SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "310X60X220SM",
      "310X75X220SM",
      "310X120X220SM"
    ]
  },
  {
    "groupKey": "POB:313X130X203SM",
    "originalMould": "313X130X203SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "313X130X203SM"
    ]
  },
  {
    "groupKey": "POB:315X145X180SM",
    "originalMould": "315X145X180SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "315X145X180SM"
    ]
  },
  {
    "groupKey": "POB:330X145X193SM",
    "originalMould": "330X145X193SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "330X145X193SM",
      "330X145X194SM"
    ]
  },
  {
    "groupKey": "POB:405X65X305SM",
    "originalMould": "405X65X305SM",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "405X65X305SM",
      "405X130X305SM",
      "405X220X305SM",
      "405X260X305SM"
    ]
  },
  {
    "groupKey": "POB:415X75X305SM",
    "originalMould": "415X75X305SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "415X75X305SM",
      "415X90X305SM"
    ]
  },
  {
    "groupKey": "POB:415X100X305SM",
    "originalMould": "415X100X305SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "415X100X305SM"
    ]
  },
  {
    "groupKey": "POB:425X150X305SM",
    "originalMould": "425X150X305SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "425X150X305SM"
    ]
  },
  {
    "groupKey": "POB:425X260X305SM",
    "originalMould": "425X260X305SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "425X260X305SM",
      "425X300X305SM"
    ]
  },
  {
    "groupKey": "POB:450X120X305SM",
    "originalMould": "450X120X305SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "450X120X305SM",
      "450X260X305SM",
      "450X300X305SM"
    ]
  },
  {
    "groupKey": "POB:500X85X370SM",
    "originalMould": "500X85X370SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "500X85X370SM",
      "500X100X370SM",
      "500X140X370SM"
    ]
  },
  {
    "groupKey": "POB:500X280X370SM",
    "originalMould": "500X280X370SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "500X280X370SM"
    ]
  },
  {
    "groupKey": "POB:520X120X370SM",
    "originalMould": "520X120X370SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "520X120X370SM"
    ]
  },
  {
    "groupKey": "POB:550X150X370SM",
    "originalMould": "550X150X370SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "550X150X370SM"
    ]
  },
  {
    "groupKey": "POB:550X160X410SM",
    "originalMould": "550X160X410SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "550X160X410SM",
      "550X200X410SM"
    ]
  },
  {
    "groupKey": "POB:610X100X410SM",
    "originalMould": "610X100X410SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "610X100X410SM",
      "610X150X410SM"
    ]
  },
  {
    "groupKey": "POB:645X200X480SM",
    "originalMould": "645X200X480SM",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "645X200X480SM",
      "645X250X480SM",
      "645X220X410SM"
    ]
  },
  {
    "groupKey": "POB:645X250X410SM",
    "originalMould": "645X250X410SM",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "645X250X410SM",
      "645X300X410SM",
      "645X350X410SM"
    ]
  },
  {
    "groupKey": "POB:660X203X480SM",
    "originalMould": "660X203X480SM",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "660X203X480SM",
      "660X250X480SM",
      "660X280X480SM"
    ]
  },
  {
    "groupKey": "POB:760X250X500SM",
    "originalMould": "760x250x500SM",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "760x250x500SM"
    ]
  },
  {
    "groupKey": "POB:840X350X559SM",
    "originalMould": "840X350X559SM",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "840X350X559SM"
    ]
  },
  {
    "groupKey": "POB:9X5X5SAT",
    "originalMould": "9X5X5SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "9X5X5SAT"
    ]
  },
  {
    "groupKey": "POB:10X4X61/2SAT",
    "originalMould": "10X4X61/2SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "10X4X61/2SAT"
    ]
  },
  {
    "groupKey": "POB:10X5X61/2SAT",
    "originalMould": "10X5X61/2SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "10X5X61/2SAT"
    ]
  },
  {
    "groupKey": "POB:14X5X10SAT",
    "originalMould": "14X5X10SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X5X10SAT"
    ]
  },
  {
    "groupKey": "POB:131/2X51/2X8SAT",
    "originalMould": "131/2X51/2X8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "131/2X51/2X8SAT"
    ]
  },
  {
    "groupKey": "POB:14X41/2X8SAT",
    "originalMould": "14X41/2X8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X41/2X8SAT"
    ]
  },
  {
    "groupKey": "POB:15X5X111/4SAT",
    "originalMould": "15X5X111/4SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "15X5X111/4SAT"
    ]
  },
  {
    "groupKey": "POB:16X5X101/2SAT",
    "originalMould": "16X5X101/2SAT",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "16X5X101/2SAT"
    ]
  },
  {
    "groupKey": "POB:16X6X101/2SAT",
    "originalMould": "16X6X101/2SAT",
    "mouldsAvailable": 3,
    "perDayOutput": 7,
    "sizes": [
      "16X6X101/2SAT"
    ]
  },
  {
    "groupKey": "POB:16X7X101/2SAT",
    "originalMould": "16x7x101/2SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16x7x101/2SAT"
    ]
  },
  {
    "groupKey": "POB:161/4X5X111/4SAT",
    "originalMould": "161/4X5X111/4SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X5X111/4SAT"
    ]
  },
  {
    "groupKey": "POB:161/4X6X111/4SAT",
    "originalMould": "161/4X6X111/4SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X6X111/4SAT"
    ]
  },
  {
    "groupKey": "POB:18X6X121/8SAT",
    "originalMould": "18X6X121/8SAT",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "18X6X121/8SAT"
    ]
  },
  {
    "groupKey": "POB:18X7X121/8SAT",
    "originalMould": "18X7X121/8SAT",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "18X7X121/8SAT"
    ]
  },
  {
    "groupKey": "POB:21X7X15SAT",
    "originalMould": "21X7X15SAT",
    "mouldsAvailable": 4,
    "perDayOutput": 7,
    "sizes": [
      "21X7X15SAT"
    ]
  },
  {
    "groupKey": "POB:21X8X15SAT",
    "originalMould": "21X8X15SAT",
    "mouldsAvailable": 2,
    "perDayOutput": 6,
    "sizes": [
      "21X8X15SAT"
    ]
  },
  {
    "groupKey": "POB:20X8X16SAT",
    "originalMould": "20X8X16SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "20X8X16SAT"
    ]
  },
  {
    "groupKey": "POB:22X8X16SAT",
    "originalMould": "22X8X16SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "22X8X16SAT"
    ]
  },
  {
    "groupKey": "POB:22X9X16SAT",
    "originalMould": "22X9X16SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "22X9X16SAT"
    ]
  },
  {
    "groupKey": "POB:22X12X16SAT",
    "originalMould": "22X12X16SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "22X12X16SAT"
    ]
  },
  {
    "groupKey": "POB:18X8X121/8SAT",
    "originalMould": "18X8X121/8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X8X121/8SAT"
    ]
  },
  {
    "groupKey": "POB:101/2X5X61/2SAT",
    "originalMould": "101/2X5X61/2SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "101/2X5X61/2SAT"
    ]
  },
  {
    "groupKey": "POB:13X31/2X8SAT",
    "originalMould": "13X31/2X8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "13X31/2X8SAT"
    ]
  },
  {
    "groupKey": "POB:131/2X41/2X8SAT",
    "originalMould": "131/2X41/2X8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "131/2X41/2X8SAT"
    ]
  },
  {
    "groupKey": "POB:13X41/2X8SAT",
    "originalMould": "13X41/2X8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "13X41/2X8SAT"
    ]
  },
  {
    "groupKey": "POB:13X5X8SAT",
    "originalMould": "13X5X8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "13X5X8SAT"
    ]
  },
  {
    "groupKey": "POB:151/2X5X10SAT",
    "originalMould": "151/2X5X10SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "151/2X5X10SAT"
    ]
  },
  {
    "groupKey": "POB:15X6X111/4SAT",
    "originalMould": "15X6X111/4SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "15X6X111/4SAT"
    ]
  },
  {
    "groupKey": "POB:161/4X7X111/4SAT",
    "originalMould": "161/4X7X111/4SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X7X111/4SAT"
    ]
  },
  {
    "groupKey": "POB:17X5X121/8SAT",
    "originalMould": "17X5X121/8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "17X5X121/8SAT"
    ]
  },
  {
    "groupKey": "POB:17X6X121/8SAT",
    "originalMould": "17X6X121/8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "17X6X121/8SAT"
    ]
  },
  {
    "groupKey": "POB:20X9X16SAT",
    "originalMould": "20X9X16SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "20X9X16SAT"
    ]
  },
  {
    "groupKey": "POB:21X6X15SAT",
    "originalMould": "21x6x15SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "21x6x15SAT"
    ]
  },
  {
    "groupKey": "POB:21X9X15SAT",
    "originalMould": "21X9X15SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "21X9X15SAT"
    ]
  },
  {
    "groupKey": "POB:22X6X16SAT",
    "originalMould": "22X6X16SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "22X6X16SAT"
    ]
  },
  {
    "groupKey": "POB:22X7X16SAT",
    "originalMould": "22X7X16SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "22X7X16SAT"
    ]
  },
  {
    "groupKey": "POB:22X10X16SAT",
    "originalMould": "22x10x16SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "22x10x16SAT"
    ]
  },
  {
    "groupKey": "POB:28X12X22SAT",
    "originalMould": "28x12x22SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "28x12x22SAT"
    ]
  },
  {
    "groupKey": "POB:18X5X121/8SAT",
    "originalMould": "18x5x121/8SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18x5x121/8SAT"
    ]
  },
  {
    "groupKey": "POB:406X125 JLG",
    "originalMould": "406x125 JLG",
    "mouldsAvailable": 5,
    "perDayOutput": 7,
    "sizes": [
      "406x125 JLG"
    ]
  },
  {
    "groupKey": "POB:323X100 JLG",
    "originalMould": "323x100 JLG",
    "mouldsAvailable": 4,
    "perDayOutput": 7,
    "sizes": [
      "323x100 JLG"
    ]
  },
  {
    "groupKey": "POB:22X7 APW",
    "originalMould": "22X7 APW",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "22X7 APW"
    ]
  },
  {
    "groupKey": "POB:15X5 S",
    "originalMould": "15X5 S",
    "mouldsAvailable": 3,
    "perDayOutput": 7,
    "sizes": [
      "15X5 S"
    ]
  },
  {
    "groupKey": "POB:12X4 SKJ",
    "originalMould": "12X4 SKJ",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "12X4 SKJ"
    ]
  },
  {
    "groupKey": "POB:12X41/2 S",
    "originalMould": "12X41/2 S",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "12X41/2 S"
    ]
  },
  {
    "groupKey": "POB:16X5 RIB JLG",
    "originalMould": "16X5 RIB JLG",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "16X5 RIB JLG"
    ]
  },
  {
    "groupKey": "POB:16X5 SKJ",
    "originalMould": "16X5 SKJ",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "16X5 SKJ"
    ]
  },
  {
    "groupKey": "POB:10X3 RIB",
    "originalMould": "10X3 RIB",
    "mouldsAvailable": 3,
    "perDayOutput": 7,
    "sizes": [
      "10X3 RIB"
    ]
  },
  {
    "groupKey": "POB:14X41/2 JLG",
    "originalMould": "14X41/2 JLG",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X41/2 JLG"
    ]
  },
  {
    "groupKey": "POB:12.5X41/4 PRIME",
    "originalMould": "12.5X41/4 PRIME",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "12.5X41/4 PRIME"
    ]
  },
  {
    "groupKey": "POB:12X41/2 PRIME",
    "originalMould": "12X41/2 PRIME",
    "mouldsAvailable": 4,
    "perDayOutput": 7,
    "sizes": [
      "12X41/2 PRIME"
    ]
  },
  {
    "groupKey": "POB:15X5 PRIME",
    "originalMould": "15X5 PRIME",
    "mouldsAvailable": 3,
    "perDayOutput": 7,
    "sizes": [
      "15X5 PRIME"
    ]
  },
  {
    "groupKey": "POB:16X5 S JLG",
    "originalMould": "16X5 S  JLG",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16X5 S  JLG"
    ]
  },
  {
    "groupKey": "POB:14X4 SKJ",
    "originalMould": "14X4 SKJ",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X4 SKJ"
    ]
  },
  {
    "groupKey": "POB:14X41/2X8 SM BRUTE",
    "originalMould": "14X41/2X8 SM BRUTE",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "14X41/2X8 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:161/4X5X111/4 SM SUPERGRIP",
    "originalMould": "161/4X5X111/4 SM SUPERGRIP",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X5X111/4 SM SUPERGRIP"
    ]
  },
  {
    "groupKey": "POB:161/4X6X111/4 SM BRUTE",
    "originalMould": "161/4X6X111/4 SM BRUTE",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "161/4X6X111/4 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:161/4X6X111/4 SM SUPERGRIP",
    "originalMould": "161/4X6X111/4 SM SUPERGRIP",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X6X111/4 SM SUPERGRIP"
    ]
  },
  {
    "groupKey": "POB:16X5X101/2 SM BRUTE",
    "originalMould": "16X5X101/2 SM  BRUTE",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16X5X101/2 SM  BRUTE"
    ]
  },
  {
    "groupKey": "POB:16X5X101/2 SM SUPERGRIP",
    "originalMould": "16X5X101/2 SM SUPERGRIP",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16X5X101/2 SM SUPERGRIP"
    ]
  },
  {
    "groupKey": "POB:16X6X101/2 SM BRUTE",
    "originalMould": "16X6X101/2 SM BRUTE",
    "mouldsAvailable": 4,
    "perDayOutput": 7,
    "sizes": [
      "16X6X101/2 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:16X6X101/2 SM SUPERGRIP",
    "originalMould": "16X6X101/2 SM SUPERGRIP",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16X6X101/2 SM SUPERGRIP"
    ]
  },
  {
    "groupKey": "POB:18X6X121/8 SM BRUTE",
    "originalMould": "18X6X121/8 SM BRUTE",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "18X6X121/8 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:18X7X121/8 SM BRUTE",
    "originalMould": "18X7X121/8 SM BRUTE",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "18X7X121/8 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:21X7X15 SM BRUTE",
    "originalMould": "21X7X15 SM BRUTE",
    "mouldsAvailable": 3,
    "perDayOutput": 7,
    "sizes": [
      "21X7X15 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:21X7X15 SM SUPERGRIP",
    "originalMould": "21X7X15 SM SUPERGRIP",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "21X7X15 SM SUPERGRIP"
    ]
  },
  {
    "groupKey": "POB:21X8X15 SM BRUTE",
    "originalMould": "21X8X15 SM BRUTE",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "21X8X15 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:22X12X16 SM BRUTE",
    "originalMould": "22X12X16 SM  BRUTE",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "22X12X16 SM  BRUTE"
    ]
  },
  {
    "groupKey": "POB:22X8X16 SM BRUTE",
    "originalMould": "22X8X16 SM BRUTE",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "22X8X16 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:22X9X16 SM BRUTE",
    "originalMould": "22X9X16 SM BRUTE",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "22X9X16 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:28X12X22 SM BRUTE",
    "originalMould": "28X12X22 SM BRUTE",
    "mouldsAvailable": 1,
    "perDayOutput": 5,
    "sizes": [
      "28X12X22 SM BRUTE"
    ]
  },
  {
    "groupKey": "POB:161/4X6X111/4 ML BRUTE",
    "originalMould": "161/4X6X111/4 ML BRUTE",
    "mouldsAvailable": 1,
    "perDayOutput": 5,
    "sizes": [
      "161/4X6X111/4 ML BRUTE"
    ]
  },
  {
    "groupKey": "POB:21X9X15SM-BR",
    "originalMould": "21X9X15SM-BR",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "21X9X15SM-BR"
    ]
  },
  {
    "groupKey": "POB:18X6X121/8SAT-SUPERGRIP",
    "originalMould": "18X6X121/8SAT-SUPERGRIP",
    "mouldsAvailable": 1,
    "perDayOutput": 5,
    "sizes": [
      "18X6X121/8SAT-SUPERGRIP"
    ]
  },
  {
    "groupKey": "POB:21X7X15 AT SUPERGRIP",
    "originalMould": "21X7X15 AT SUPERGRIP",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "21X7X15 AT SUPERGRIP"
    ]
  },
  {
    "groupKey": "POB:405X220X305SAT",
    "originalMould": "405X220X305SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "405X220X305SAT"
    ]
  },
  {
    "groupKey": "POB:15X4X111/4SM",
    "originalMould": "15x4x111/4SM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "15x4x111/4SM"
    ]
  },
  {
    "groupKey": "POB:16X6X101/2MSAT",
    "originalMould": "16X6X101/2MSAT",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "16X6X101/2MSAT"
    ]
  },
  {
    "groupKey": "POB:18X6X121/8MSAT",
    "originalMould": "18X6X121/8MSAT",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "18X6X121/8MSAT"
    ]
  },
  {
    "groupKey": "POB:18X7X121/8MSAT",
    "originalMould": "18X7X121/8MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X7X121/8MSAT"
    ]
  },
  {
    "groupKey": "POB:21X7X15MSAT",
    "originalMould": "21X7X15MSAT",
    "mouldsAvailable": 4,
    "perDayOutput": 7,
    "sizes": [
      "21X7X15MSAT"
    ]
  },
  {
    "groupKey": "POB:21X8X15MSAT",
    "originalMould": "21X8X15MSAT",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "21X8X15MSAT"
    ]
  },
  {
    "groupKey": "POB:16X5X101/2SAT(CROWNED)",
    "originalMould": "16X5X101/2SAT(CROWNED)",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16X5X101/2SAT(CROWNED)"
    ]
  },
  {
    "groupKey": "POB:131/2X51/2X8MSAT",
    "originalMould": "131/2X51/2X8MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "131/2X51/2X8MSAT"
    ]
  },
  {
    "groupKey": "POB:14X41/2X8MSAT",
    "originalMould": "14X41/2X8MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X41/2X8MSAT"
    ]
  },
  {
    "groupKey": "POB:161/4X6X111/4MSAT",
    "originalMould": "161/4X6X111/4MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X6X111/4MSAT"
    ]
  },
  {
    "groupKey": "POB:16X5X101/2MSAT",
    "originalMould": "16X5X101/2MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16X5X101/2MSAT"
    ]
  },
  {
    "groupKey": "POB:18X8X121/8MSAT",
    "originalMould": "18X8X121/8MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X8X121/8MSAT"
    ]
  },
  {
    "groupKey": "POB:22X12X16MSAT",
    "originalMould": "22X12X16MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "22X12X16MSAT"
    ]
  },
  {
    "groupKey": "POB:22X9X16MSAT",
    "originalMould": "22X9X16MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 5,
    "sizes": [
      "22X9X16MSAT"
    ]
  },
  {
    "groupKey": "POB:10X5X61/2MSAT",
    "originalMould": "10X5X61/2MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "10X5X61/2MSAT"
    ]
  },
  {
    "groupKey": "POB:161/4X5X111/4MSAT",
    "originalMould": "161/4X5X111/4MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X5X111/4MSAT"
    ]
  },
  {
    "groupKey": "POB:16 1/4X7X11 1/4(413X178-289) SAT",
    "originalMould": "16 1/4x7x11 1/4(413x178-289) SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "16 1/4x7x11 1/4(413x178-289) SAT"
    ]
  },
  {
    "groupKey": "POB:161/4X7X111/4MSAT",
    "originalMould": "161/4X7X111/4MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X7X111/4MSAT"
    ]
  },
  {
    "groupKey": "POB:18X9X121/8MSAT",
    "originalMould": "18X9X121/8MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X9X121/8MSAT"
    ]
  },
  {
    "groupKey": "POB:20X8X16MSAT",
    "originalMould": "20X8X16MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "20X8X16MSAT"
    ]
  },
  {
    "groupKey": "POB:21X6X15MSAT",
    "originalMould": "21X6X15MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "21X6X15MSAT"
    ]
  },
  {
    "groupKey": "POB:18X5X121/8MSAT",
    "originalMould": "18X5X121/8MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X5X121/8MSAT"
    ]
  },
  {
    "groupKey": "POB:413X178-289SAT",
    "originalMould": "413x178-289SAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "413x178-289SAT"
    ]
  },
  {
    "groupKey": "POB:10X5X61/2MSM",
    "originalMould": "10X5X61/2MSM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "10X5X61/2MSM"
    ]
  },
  {
    "groupKey": "POB:131/2X51/2X8MSM",
    "originalMould": "131/2X51/2X8MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "131/2X51/2X8MSM"
    ]
  },
  {
    "groupKey": "POB:17X5X121/8MSM",
    "originalMould": "17X5X121/8MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "17X5X121/8MSM"
    ]
  },
  {
    "groupKey": "POB:14X41/2X8MSM",
    "originalMould": "14X41/2X8MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X41/2X8MSM"
    ]
  },
  {
    "groupKey": "POB:16X7X101/2MSM",
    "originalMould": "16x7x101/2MSM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "16x7x101/2MSM"
    ]
  },
  {
    "groupKey": "POB:16X6X101/2MSM",
    "originalMould": "16X6X101/2MSM",
    "mouldsAvailable": 4,
    "perDayOutput": 7,
    "sizes": [
      "16X6X101/2MSM"
    ]
  },
  {
    "groupKey": "POB:9X5X5MSM",
    "originalMould": "9X5X5MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "9X5X5MSM"
    ]
  },
  {
    "groupKey": "POB:161/4X6X111/4MSM",
    "originalMould": "161/4X6X111/4MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X6X111/4MSM"
    ]
  },
  {
    "groupKey": "POB:21X7X15MSM",
    "originalMould": "21X7X15MSM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "21X7X15MSM"
    ]
  },
  {
    "groupKey": "POB:18X6X121/8MSM",
    "originalMould": "18X6X121/8MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X6X121/8MSM"
    ]
  },
  {
    "groupKey": "POB:22X8X16MSM",
    "originalMould": "22X8X16MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "22X8X16MSM"
    ]
  },
  {
    "groupKey": "POB:22X12X16MSM",
    "originalMould": "22X12X16MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "22X12X16MSM"
    ]
  },
  {
    "groupKey": "POB:15X5X111/4MSM",
    "originalMould": "15X5X111/4MSM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "15X5X111/4MSM"
    ]
  },
  {
    "groupKey": "POB:18X7X121/8MSM",
    "originalMould": "18X7X121/8MSM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "18X7X121/8MSM"
    ]
  },
  {
    "groupKey": "POB:21X9X15MSM",
    "originalMould": "21X9X15MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "21X9X15MSM"
    ]
  },
  {
    "groupKey": "POB:20X5X16MSM",
    "originalMould": "20X5X16MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "20X5X16MSM"
    ]
  },
  {
    "groupKey": "POB:16X5X101/2MSM",
    "originalMould": "16X5X101/2MSM",
    "mouldsAvailable": 3,
    "perDayOutput": 7,
    "sizes": [
      "16X5X101/2MSM"
    ]
  },
  {
    "groupKey": "POB:18X5X121/8MSM",
    "originalMould": "18X5X121/8MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X5X121/8MSM"
    ]
  },
  {
    "groupKey": "POB:21X8X15MSM",
    "originalMould": "21X8X15MSM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "21X8X15MSM"
    ]
  },
  {
    "groupKey": "POB:10X4X61/2MSM",
    "originalMould": "10X4X61/2MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "10X4X61/2MSM"
    ]
  },
  {
    "groupKey": "POB:12X41/2X8MSM",
    "originalMould": "12X41/2X8MSM",
    "mouldsAvailable": 2,
    "perDayOutput": 7,
    "sizes": [
      "12X41/2X8MSM"
    ]
  },
  {
    "groupKey": "POB:20X8X16MSM",
    "originalMould": "20X8X16MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "20X8X16MSM"
    ]
  },
  {
    "groupKey": "POB:22X10X16MSM",
    "originalMould": "22X10X16MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 5,
    "sizes": [
      "22X10X16MSM"
    ]
  },
  {
    "groupKey": "POB:28X12X22MSM",
    "originalMould": "28X12X22MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "28X12X22MSM"
    ]
  },
  {
    "groupKey": "POB:161/4X7X111/4MSM",
    "originalMould": "161/4x7x111/4MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4x7x111/4MSM"
    ]
  },
  {
    "groupKey": "POB:15X4X111/4MSM",
    "originalMould": "15x4x111/4MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "15x4x111/4MSM"
    ]
  },
  {
    "groupKey": "POB:22X9X16MSM",
    "originalMould": "22X9X16MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 6,
    "sizes": [
      "22X9X16MSM"
    ]
  },
  {
    "groupKey": "POB:14X5X10MSM",
    "originalMould": "14X5X10MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "14X5X10MSM"
    ]
  },
  {
    "groupKey": "POB:22X14X16MSM",
    "originalMould": "22X14X16MSM",
    "mouldsAvailable": 0,
    "perDayOutput": 0,
    "sizes": [
      "22X14X16MSM"
    ]
  },
  {
    "groupKey": "POB:101/2X5X61/2MSM",
    "originalMould": "101/2X5X61/2MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "101/2X5X61/2MSM"
    ]
  },
  {
    "groupKey": "POB:18X8X121/8MSM",
    "originalMould": "18X8X121/8MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X8X121/8MSM"
    ]
  },
  {
    "groupKey": "POB:10X43/4X61/2MSM",
    "originalMould": "10X43/4X61/2MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "10X43/4X61/2MSM"
    ]
  },
  {
    "groupKey": "POB:40X16X30MSM",
    "originalMould": "40X16X30MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "40X16X30MSM"
    ]
  },
  {
    "groupKey": "POB:28X16X22MSM",
    "originalMould": "28X16X22MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 4,
    "sizes": [
      "28X16X22MSM"
    ]
  },
  {
    "groupKey": "POB:12X51/2X8MSM",
    "originalMould": "12X51/2X8MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "12X51/2X8MSM"
    ]
  },
  {
    "groupKey": "POB:12X4X8MSM",
    "originalMould": "12X4X8MSM",
    "mouldsAvailable": 0,
    "perDayOutput": 7,
    "sizes": [
      "12X4X8MSM"
    ]
  },
  {
    "groupKey": "POB:161/4X5X111/4MSM",
    "originalMould": "161/4X5X111/4MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "161/4X5X111/4MSM"
    ]
  },
  {
    "groupKey": "POB:18X9X121/8MSM",
    "originalMould": "18X9X121/8MSM",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "18X9X121/8MSM"
    ]
  },
  {
    "groupKey": "POB:22X8X16MSAT",
    "originalMould": "22X8X16MSAT",
    "mouldsAvailable": 1,
    "perDayOutput": 7,
    "sizes": [
      "22X8X16MSAT"
    ]
  }
];

export function normalizeMouldKey(val: string): string {
  return val.replace(/\s+/g, " ").trim().toUpperCase();
}

const POB_SIZE_TO_GROUP = new Map<string, PobMouldGroupDefaults>();
const POB_GROUP_BY_KEY = new Map<string, PobMouldGroupDefaults>();

for (const grp of POB_MOULD_DEFAULTS) {
  POB_GROUP_BY_KEY.set(grp.groupKey.toUpperCase(), grp);
  for (const sz of grp.sizes) {
    POB_SIZE_TO_GROUP.set(normalizeMouldKey(sz), grp);
  }
}

export function getPobGroupForSize(sizeName: string): PobMouldGroupDefaults | undefined {
  return POB_SIZE_TO_GROUP.get(normalizeMouldKey(sizeName));
}

export function getPobGroupByKey(key: string): PobMouldGroupDefaults | undefined {
  return POB_GROUP_BY_KEY.get(key.trim().toUpperCase());
}
