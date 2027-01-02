/** Types offered for a logged instrument approach. The type is optional and is
 *  descriptive only: currency always uses the approach count. */
export const APPROACH_TYPES = ["ILS", "LOC", "LPV", "LP", "LNAV/VNAV", "LNAV", "RNP AR", "VOR", "NDB", "Other"] as const

/** Keeps one slot per logged approach, or nothing when no type was recorded. */
export function normalizeApproachTypes(types: string[] | undefined, count: number): string[] | undefined {
  const kept = Array.from({ length: Math.min(count, types?.length ?? 0) }, (_, index) => types?.[index]?.trim() ?? "")
  while (kept.length && !kept.at(-1)) kept.pop()
  return kept.length ? kept : undefined
}

/** "3 (2 ILS, LPV)" for a printed row; just the count when no types are known. */
export function describeApproaches(count: number, types?: string[]): string {
  if (!count) return ""
  const totals = new Map<string, number>()
  for (const type of normalizeApproachTypes(types, count) ?? []) if (type) totals.set(type, (totals.get(type) ?? 0) + 1)
  const detail = [...totals].map(([type, uses]) => (uses > 1 ? `${uses} ${type}` : type)).join(", ")
  return detail ? `${count} (${detail})` : String(count)
}
