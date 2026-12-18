/** Bangladesh has no daylight saving: always UTC+6. */
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface RevenueWindows {
  /** Start of today in Dhaka (00:00 UTC+6), as a UTC instant. */
  today: Date;
  /** Start of the day 6 days before today: "today + the 6 days before" = 7 calendar days. */
  last7Days: Date;
  /** Start of the day 29 days before today: 30 calendar days. */
  last30Days: Date;
}

/** Calendar-day windows in Dhaka time, so "today" matches what the shop owner sees on the wall clock. */
export function revenueWindows(now: Date = new Date()): RevenueWindows {
  const dhakaNow = now.getTime() + DHAKA_OFFSET_MS;
  const startOfDhakaDay = Math.floor(dhakaNow / DAY_MS) * DAY_MS - DHAKA_OFFSET_MS;
  return {
    today: new Date(startOfDhakaDay),
    last7Days: new Date(startOfDhakaDay - 6 * DAY_MS),
    last30Days: new Date(startOfDhakaDay - 29 * DAY_MS),
  };
}
