import { revenueWindows } from './revenue-windows.js';

describe('revenueWindows (Dhaka calendar days)', () => {
  it('starts "today" at 00:00 in Dhaka (18:00 UTC the day before)', () => {
    // 2026-12-18 10:00 UTC = 16:00 in Dhaka, still the 18th.
    const w = revenueWindows(new Date('2026-12-18T10:00:00Z'));
    expect(w.today.toISOString()).toBe('2026-12-17T18:00:00.000Z');
    expect(w.last7Days.toISOString()).toBe('2026-12-11T18:00:00.000Z');
    expect(w.last30Days.toISOString()).toBe('2026-11-18T18:00:00.000Z');
  });

  it('moves to the next Dhaka day at 18:00 UTC', () => {
    const before = revenueWindows(new Date('2026-12-18T17:59:59Z')).today;
    const after = revenueWindows(new Date('2026-12-18T18:00:00Z')).today;
    expect(before.toISOString()).toBe('2026-12-17T18:00:00.000Z');
    expect(after.toISOString()).toBe('2026-12-18T18:00:00.000Z');
  });

  it('works across a year boundary', () => {
    const w = revenueWindows(new Date('2027-01-02T03:00:00Z'));
    expect(w.today.toISOString()).toBe('2027-01-01T18:00:00.000Z');
    expect(w.last7Days.toISOString()).toBe('2026-12-26T18:00:00.000Z');
  });
});
