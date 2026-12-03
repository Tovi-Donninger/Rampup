export const DEFAULT_TIMEZONE = 'Asia/Jerusalem';

/** Today's date (YYYY-MM-DD) in the given IANA timezone, e.g. the company's. */
export function todayIn(timezone: string | null | undefined, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || DEFAULT_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    // Unknown timezone name: fall back to the default instead of crashing the page.
    return todayIn(DEFAULT_TIMEZONE, now);
  }
}
