/**
 * Calendar (.ics), IST formatting, and safe join-window helpers for Guide Calls.
 */

export function isSafeHttpsUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Formats an ISO-8601 UTC timestamp in India Standard Time (Asia/Kolkata).
 */
export function formatIstDateTime(isoUtc: string): string {
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return isoUtc;
  const datePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
  const timePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
  return `${datePart} · ${timePart} IST`;
}

/**
 * Returns true ONLY from 10 minutes before scheduledAt up to 60 minutes after scheduledAt.
 */
export function isJoinCallEnabled(
  scheduledAtIso: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!scheduledAtIso) return false;
  const schedMs = Date.parse(scheduledAtIso);
  if (!Number.isFinite(schedMs)) return false;
  const TEN_MIN_MS = 10 * 60 * 1000;
  const SIXTY_MIN_MS = 60 * 60 * 1000;
  return nowMs >= schedMs - TEN_MIN_MS && nowMs <= schedMs + SIXTY_MIN_MS;
}

export function formatTimeUntilJoinWindow(
  scheduledAtIso: string,
  nowMs: number = Date.now()
): string {
  const schedMs = Date.parse(scheduledAtIso);
  if (!Number.isFinite(schedMs)) return '';
  const openMs = schedMs - 10 * 60 * 1000;
  const diffMs = openMs - nowMs;
  if (diffMs <= 0) return 'Join button is open now.';
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) {
    return `Join opens in ${totalMinutes} min (10 min before your call).`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) {
    return mins > 0
      ? `Join opens in ${hours}h ${mins}m (10 min before your call).`
      : `Join opens in ${hours}h (10 min before your call).`;
  }
  const days = Math.floor(hours / 24);
  return `Join button unlocks 10 min before your call (${days}d away).`;
}

function toIcsUtcStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export interface CallIcsInput {
  id: string;
  title: string;
  description: string;
  location: string;
  startIso: string;
  durationMinutes?: number;
}

export function buildCallIcs(input: CallIcsInput): string {
  const start = new Date(input.startIso);
  const durationMin = input.durationMinutes ?? 20;
  const end = new Date(start.getTime() + durationMin * 60 * 1000);
  const nowStamp = toIcsUtcStamp(new Date());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Divtara//Guide Call//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(input.id)}@divtara.app`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${toIcsUtcStamp(start)}`,
    `DTEND:${toIcsUtcStamp(end)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(input.description)}`,
    `LOCATION:${escapeIcsText(input.location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  const blob = new Blob([icsContent], {type: 'text/calendar;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
