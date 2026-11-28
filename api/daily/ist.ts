import {DateTime} from 'luxon';
import type {WeekDayDot} from '../../src/types/dailyAsk.ts';

export const IST_ZONE = 'Asia/Kolkata';

const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns the calendar date in IST (Asia/Kolkata, UTC+05:30) as YYYY-MM-DD.
 * Example: 2026-11-27T18:29:59Z -> 2026-11-27; 2026-11-27T18:30:00Z -> 2026-11-28.
 */
export function getIstDateString(now: Date = new Date()): string {
  return DateTime.fromJSDate(now, {zone: IST_ZONE}).toFormat('yyyy-MM-dd');
}

/**
 * Formats an IST YYYY-MM-DD date string into a warm human label (e.g. "Fri, 27 Nov").
 */
export function formatIstDateLabel(dateIst: string): string {
  const dt = DateTime.fromISO(dateIst, {zone: IST_ZONE});
  if (!dt.isValid) return 'Today';
  return dt.toFormat('ccc, d LLL');
}

/**
 * Shifts an IST YYYY-MM-DD date string by `deltaDays` calendar days.
 */
export function shiftIstDate(dateIst: string, deltaDays: number): string {
  const dt = DateTime.fromISO(dateIst, {zone: IST_ZONE});
  if (!dt.isValid) return dateIst;
  return dt.plus({days: deltaDays}).toFormat('yyyy-MM-dd');
}

/**
 * Returns the 7 days (Mon..Sun) of the IST week containing `now`,
 * marking which dates have an opened daily note and which date is today.
 */
export function buildIstWeekDots(
  openedDatesIst: Iterable<string>,
  now: Date = new Date()
): WeekDayDot[] {
  const todayDt = DateTime.fromJSDate(now, {zone: IST_ZONE}).startOf('day');
  const todayIst = todayDt.toFormat('yyyy-MM-dd');
  // Luxon weekday: 1 = Monday ... 7 = Sunday
  const monday = todayDt.minus({days: todayDt.weekday - 1});

  const openedSet = new Set<string>();
  for (const d of openedDatesIst) {
    if (ISO_DATE_RE.test(d)) {
      openedSet.add(d);
    }
  }

  const dots: WeekDayDot[] = [];
  for (let i = 0; i < 7; i++) {
    const dayDt = monday.plus({days: i});
    const dateIst = dayDt.toFormat('yyyy-MM-dd');
    dots.push({
      dateIst,
      label: WEEKDAY_INITIALS[i],
      opened: openedSet.has(dateIst),
      isToday: dateIst === todayIst,
      isFuture: dateIst > todayIst,
    });
  }

  return dots;
}

/**
 * Computes consecutive IST days with an opened daily note.
 * - If today (IST) is opened, counts backwards from today.
 * - If today is not yet opened, counts backwards from yesterday (IST) so the user's
 *   active streak does not falsely reset to 0 before their morning check-in.
 * - Any gap of 1+ full IST day resets the streak.
 */
export function computeConsecutiveStreak(
  openedDatesIst: Iterable<string>,
  todayIst: string
): number {
  const openedSet = new Set<string>();
  for (const d of openedDatesIst) {
    if (ISO_DATE_RE.test(d) && d <= todayIst) {
      openedSet.add(d);
    }
  }

  let cursor: string;
  if (openedSet.has(todayIst)) {
    cursor = todayIst;
  } else {
    const yesterday = shiftIstDate(todayIst, -1);
    if (openedSet.has(yesterday)) {
      cursor = yesterday;
    } else {
      return 0;
    }
  }

  let streak = 0;
  while (openedSet.has(cursor)) {
    streak++;
    cursor = shiftIstDate(cursor, -1);
  }
  return streak;
}
