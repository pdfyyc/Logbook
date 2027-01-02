/** Today's calendar date where the pilot is. `toISOString()` gives the UTC
 *  date, which is already tomorrow during a Canadian evening. */
export function localIsoDate(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The pilot's calendar day as UTC midnight, which is how the currency and
 *  report engines represent dates. */
export function localCalendarDay(date: Date = new Date()): Date {
  return new Date(`${localIsoDate(date)}T00:00:00Z`)
}
