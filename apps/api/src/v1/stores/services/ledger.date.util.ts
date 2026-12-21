/**
 * @file Africa/Accra date helpers for ledger movements, year-end markers,
 * and two-digit year numbering.
 */
const ACCRA_TZ = "Africa/Accra";

/**
 * Returns YYYY-MM-DD in `Africa/Accra` for a given instant.
 */
export function accraDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ACCRA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Returns a UTC midnight Date representing the `Africa/Accra` calendar date.
 */
export function accraCalendarDateUtc(date: Date = new Date()): Date {
  const [y, m, d] = accraDateKey(date).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function accraYear(date: Date = new Date()): number {
  return accraCalendarDateUtc(date).getUTCFullYear();
}

export function accraTwoDigitYear(date: Date = new Date()): string {
  return String(accraYear(date) % 100).padStart(2, "0");
}
