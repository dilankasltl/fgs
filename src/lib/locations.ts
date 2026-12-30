export const LOCATION_SECTIONS = ["A", "B", "C"] as const;
export const LOCATION_RACKS = [1, 2, 3, 4] as const;
export const LOCATION_POSITIONS = 16;
export const WIP_LOCATION_COUNT = 10;

export function generateLocationList(): string[] {
  const locations: string[] = [];
  for (const section of LOCATION_SECTIONS) {
    for (const rack of LOCATION_RACKS) {
      for (let pos = 1; pos <= LOCATION_POSITIONS; pos += 1) {
        locations.push(`${section}-${rack}-${pos}`);
      }
    }
  }
  for (let w = 1; w <= WIP_LOCATION_COUNT; w += 1) {
    locations.push(`WIP${w}`);
  }
  return locations;
}

export const ALL_LOCATIONS: string[] = generateLocationList();
export const ALL_LOCATION_SET: Set<string> = new Set(ALL_LOCATIONS);

export function normalizeLocationCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isWipLocation(loc: string): boolean {
  return /^WIP([1-9]|10)$/i.test(loc.trim());
}

export function getLocationSection(loc: string): "A" | "B" | "C" | "WIP" | "" {
  const clean = normalizeLocationCode(loc);
  if (isWipLocation(clean)) return "WIP";
  const prefix = clean.split("-")[0];
  if (prefix === "A" || prefix === "B" || prefix === "C") {
    return prefix;
  }
  return "";
}

export function getLocationsForSection(section: "A" | "B" | "C" | "WIP"): string[] {
  return ALL_LOCATIONS.filter((loc) => getLocationSection(loc) === section);
}
