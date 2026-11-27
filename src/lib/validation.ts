import type {BirthPlace, SituationKey, TimeConfidence} from '../types/divtara';

export const CONSENT_POLICY_VERSION = '2026-04-dpdp-v1';

const VALID_SITUATIONS = new Set<SituationKey>([
  'career',
  'love',
  'money',
  'family',
  'decision',
  'stuck',
]);

const VALID_CONFIDENCES = new Set<TimeConfidence>(['exact', 'approximate', 'unknown']);

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Normalizes a phone number into E.164 format. Defaults 10-digit Indian numbers to +91.
 * Returns null if the number does not match E.164 rules (+ followed by 7-19 digits).
 */
export function normalizePhoneNumber(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-()]/g, '');
  if (!cleaned) return null;

  let e164: string;
  if (cleaned.startsWith('+')) {
    e164 = cleaned;
  } else if (/^[6-9]\d{9}$/.test(cleaned)) {
    e164 = `+91${cleaned}`;
  } else if (/^0[6-9]\d{9}$/.test(cleaned)) {
    e164 = `+91${cleaned.slice(1)}`;
  } else if (/^91[6-9]\d{9}$/.test(cleaned)) {
    e164 = `+${cleaned}`;
  } else if (/^\d{10}$/.test(cleaned)) {
    e164 = `+91${cleaned}`;
  } else {
    return null;
  }

  if (!/^\+[0-9]{7,19}$/.test(e164) || e164.length < 8 || e164.length > 20) {
    return null;
  }

  return e164;
}

export function isValidName(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed.length >= 1 && trimmed.length <= 60;
}

export function isValidBirthDateFormat(dob: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  const [yStr, mStr, dStr] = dob.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (y < 1900 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export function isAtLeast18(dob: string, referenceDate: Date = new Date()): boolean {
  if (!isValidBirthDateFormat(dob)) return false;
  const [y, m, d] = dob.split('-').map(Number);
  const todayY = referenceDate.getFullYear();
  const todayM = referenceDate.getMonth() + 1;
  const todayD = referenceDate.getDate();

  let age = todayY - y;
  if (todayM < m || (todayM === m && todayD < d)) {
    age -= 1;
  }
  return age >= 18;
}

export function isValidBirthTime(
  birthTime: string | null,
  confidence: TimeConfidence
): boolean {
  if (!VALID_CONFIDENCES.has(confidence)) return false;
  if (confidence === 'unknown') {
    return birthTime === null;
  }
  if (typeof birthTime !== 'string' || !/^[0-2][0-9]:[0-5][0-9]$/.test(birthTime)) {
    return false;
  }
  const hour = Number(birthTime.slice(0, 2));
  return hour >= 0 && hour <= 23;
}

export function isValidBirthPlace(bp: BirthPlace | null | undefined): bp is BirthPlace {
  if (!bp || typeof bp !== 'object') return false;
  return (
    typeof bp.city === 'string' &&
    bp.city.trim().length >= 1 &&
    bp.city.trim().length <= 100 &&
    typeof bp.state === 'string' &&
    bp.state.trim().length <= 100 &&
    typeof bp.country === 'string' &&
    bp.country.trim().length >= 1 &&
    bp.country.trim().length <= 60 &&
    typeof bp.lat === 'number' &&
    Number.isFinite(bp.lat) &&
    bp.lat >= -90 &&
    bp.lat <= 90 &&
    typeof bp.lng === 'number' &&
    Number.isFinite(bp.lng) &&
    bp.lng >= -180 &&
    bp.lng <= 180 &&
    (bp.source === 'cities' || bp.source === 'nominatim')
  );
}

export function isValidContextAnswers(arr: number[]): boolean {
  return (
    Array.isArray(arr) &&
    arr.length === 3 &&
    arr.every((n) => Number.isInteger(n) && n >= 0 && n <= 10)
  );
}

export function isValidNote(note: string): boolean {
  return typeof note === 'string' && note.length <= 90;
}

export function isValidSituation(sit: string): sit is SituationKey {
  return VALID_SITUATIONS.has(sit as SituationKey);
}

export interface ProfileValidationInput {
  name: string;
  birthDate: string;
  birthTime: string | null;
  timeConfidence: TimeConfidence;
  birthPlace: BirthPlace | null;
  situation: SituationKey;
  contextAnswers: number[];
  note: string;
}

export interface SanitizedProfileFields {
  name: string;
  birthDate: string;
  birthTime: string | null;
  timeConfidence: TimeConfidence;
  birthPlace: BirthPlace;
  situation: SituationKey;
  contextAnswers: [number, number, number];
  note: string;
}

export function validateProfileFields(
  input: ProfileValidationInput,
  referenceDate: Date = new Date()
): {ok: true; data: SanitizedProfileFields} | {ok: false; error: string} {
  const trimmedName = input.name.trim();
  if (!isValidName(trimmedName)) {
    return {ok: false, error: 'Please enter your name (1 to 60 characters).'};
  }

  if (!isValidBirthDateFormat(input.birthDate)) {
    return {ok: false, error: 'Please enter a valid date of birth.'};
  }

  if (!isAtLeast18(input.birthDate, referenceDate)) {
    return {ok: false, error: 'This service is available for adults aged 18 or older.'};
  }

  if (!VALID_CONFIDENCES.has(input.timeConfidence)) {
    return {ok: false, error: 'Please choose how sure you are of your birth time.'};
  }

  const normalizedBirthTime = input.timeConfidence === 'unknown' ? null : input.birthTime;
  if (!isValidBirthTime(normalizedBirthTime, input.timeConfidence)) {
    return {
      ok: false,
      error: 'Please enter your time of birth, or choose "Unknown".',
    };
  }

  if (!isValidBirthPlace(input.birthPlace)) {
    return {ok: false, error: 'Please choose your place of birth from the suggestions.'};
  }

  if (!isValidSituation(input.situation)) {
    return {ok: false, error: 'Please choose what brings you here.'};
  }

  if (!isValidContextAnswers(input.contextAnswers)) {
    return {ok: false, error: 'Please complete the three context questions.'};
  }

  const trimmedNote = input.note.trim().slice(0, 90);
  if (!isValidNote(trimmedNote)) {
    return {ok: false, error: 'Note must be 90 characters or fewer.'};
  }

  return {
    ok: true,
    data: {
      name: trimmedName,
      birthDate: input.birthDate,
      birthTime: normalizedBirthTime,
      timeConfidence: input.timeConfidence,
      birthPlace: {
        city: input.birthPlace.city.trim().slice(0, 100),
        state: input.birthPlace.state.trim().slice(0, 100),
        country: input.birthPlace.country.trim().slice(0, 60),
        lat: Number(input.birthPlace.lat.toFixed(6)),
        lng: Number(input.birthPlace.lng.toFixed(6)),
        source: input.birthPlace.source,
      },
      situation: input.situation,
      contextAnswers: [
        input.contextAnswers[0],
        input.contextAnswers[1],
        input.contextAnswers[2],
      ],
      note: trimmedNote,
    },
  };
}

export function formatBirthDateDisplay(dob: string): string {
  if (!isValidBirthDateFormat(dob)) return dob;
  const [y, m, d] = dob.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

export function formatBirthTimeDisplay(
  birthTime: string | null,
  confidence: TimeConfidence
): string {
  if (confidence === 'unknown' || !birthTime) {
    return 'Birth time unknown';
  }
  const [hStr, minStr] = birthTime.split(':');
  const h24 = Number(hStr);
  if (!Number.isFinite(h24)) return birthTime;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const base = `${h12}:${minStr} ${suffix}`;
  return confidence === 'approximate' ? `~${base}` : base;
}

export function formatBirthPlaceDisplay(bp: BirthPlace | null): string {
  if (!bp) return '';
  if (bp.state && bp.state.toLowerCase() !== bp.city.toLowerCase()) {
    return `${bp.city}, ${bp.state}`;
  }
  return bp.country ? `${bp.city}, ${bp.country}` : bp.city;
}
