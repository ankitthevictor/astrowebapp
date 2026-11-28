import {find as findTimezone} from 'geo-tz';
import {DateTime} from 'luxon';
import type {TimezoneResolution} from '../../src/types/chart.ts';
import type {TimeConfidence} from '../../src/types/divtara.ts';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Resolve an IANA timezone from geographic coordinates via `geo-tz`.
 * Falls back to a longitude-derived `Etc/GMT±N` zone only for open-ocean points
 * with no territorial timezone polygon. Never hard-codes +05:30.
 */
export function lookupIanaTimezone(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new Error('Latitude must be between -90 and 90.');
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error('Longitude must be between -180 and 180.');
  }

  const zones = findTimezone(lat, lng);
  if (zones && zones.length > 0 && zones[0]) {
    return zones[0];
  }

  // Open-ocean fallback using standard nautical 15-degree meridian strips.
  // Note: IANA Etc/GMT signs are inverted relative to ISO UTC offsets.
  const hours = Math.max(-12, Math.min(12, Math.round(lng / 15)));
  if (hours === 0) return 'Etc/UTC';
  return hours > 0 ? `Etc/GMT-${hours}` : `Etc/GMT+${Math.abs(hours)}`;
}

export function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(Math.round(offsetMinutes));
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return `${sign}${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Convert local birth date and time at (lat, lng) to an exact UTC Date
 * using the coordinate's IANA timezone and Luxon's historical tzdb rules
 * (including India 1942-1945 War Time +06:30 and pre-1906 local mean times).
 */
export function resolveTimezoneAndUtc(
  birthDate: string,
  birthTime: string | null,
  timeConfidence: TimeConfidence,
  lat: number,
  lng: number
): {resolution: TimezoneResolution; utcDate: Date} {
  const dateMatch = DATE_RE.exec(birthDate.trim());
  if (!dateMatch) {
    throw new Error('birthDate must be in YYYY-MM-DD format.');
  }
  const year = Number.parseInt(dateMatch[1], 10);
  const month = Number.parseInt(dateMatch[2], 10);
  const day = Number.parseInt(dateMatch[3], 10);

  let hour = 12;
  let minute = 0;
  let usedDefaultNoon = false;

  if (timeConfidence === 'unknown' || !birthTime || birthTime.trim() === '') {
    usedDefaultNoon = true;
  } else {
    const timeMatch = TIME_RE.exec(birthTime.trim());
    if (!timeMatch) {
      throw new Error('birthTime must be in HH:mm (24-hour) format.');
    }
    hour = Number.parseInt(timeMatch[1], 10);
    minute = Number.parseInt(timeMatch[2], 10);
  }

  const ianaTimezone = lookupIanaTimezone(lat, lng);
  const localDt = DateTime.fromObject(
    {year, month, day, hour, minute, second: 0, millisecond: 0},
    {zone: ianaTimezone}
  );

  if (!localDt.isValid) {
    throw new Error(`Invalid local birth date/time: ${localDt.invalidExplanation ?? 'unknown error'}`);
  }

  const utcDt = localDt.toUTC();
  const utcDate = utcDt.toJSDate();
  const utcOffsetMinutes = localDt.offset;

  return {
    utcDate,
    resolution: {
      ianaTimezone,
      localDateTimeIso: localDt.toISO() ?? '',
      utcDateTimeIso: utcDt.toISO() ?? utcDate.toISOString(),
      utcOffsetMinutes,
      utcOffsetFormatted: formatUtcOffset(utcOffsetMinutes),
      usedDefaultNoon,
    },
  };
}
