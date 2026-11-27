import {describe, expect, it} from 'vitest';
import {
  formatBirthDateDisplay,
  formatBirthPlaceDisplay,
  formatBirthTimeDisplay,
  isAtLeast18,
  isValidBirthDateFormat,
  isValidBirthTime,
  normalizePhoneNumber,
  validateProfileFields,
} from '../src/lib/validation';
import type {BirthPlace} from '../src/types/divtara';

const SAMPLE_PLACE: BirthPlace = {
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  lat: 12.9716,
  lng: 77.5946,
  source: 'cities',
};

describe('normalizePhoneNumber', () => {
  it('defaults 10-digit Indian mobile numbers to +91', () => {
    expect(normalizePhoneNumber('9876543210')).toBe('+919876543210');
    expect(normalizePhoneNumber('98765 43210')).toBe('+919876543210');
    expect(normalizePhoneNumber('098765-43210')).toBe('+919876543210');
    expect(normalizePhoneNumber('919876543210')).toBe('+919876543210');
  });

  it('preserves explicit international E.164 numbers', () => {
    expect(normalizePhoneNumber('+91 98765 43210')).toBe('+919876543210');
    expect(normalizePhoneNumber('+1 415 555 0199')).toBe('+14155550199');
  });

  it('rejects malformed or short numbers', () => {
    expect(normalizePhoneNumber('')).toBeNull();
    expect(normalizePhoneNumber('12345')).toBeNull();
    expect(normalizePhoneNumber('+123')).toBeNull();
    expect(normalizePhoneNumber('abc9876543')).toBeNull();
  });
});

describe('birth date & 18+ age validation', () => {
  it('validates calendar dates strictly', () => {
    expect(isValidBirthDateFormat('1994-03-14')).toBe(true);
    expect(isValidBirthDateFormat('2000-02-29')).toBe(true);
    expect(isValidBirthDateFormat('2001-02-29')).toBe(false);
    expect(isValidBirthDateFormat('1994-13-01')).toBe(false);
    expect(isValidBirthDateFormat('14-03-1994')).toBe(false);
  });

  it('enforces 18+ age boundary accurately', () => {
    const ref = new Date(2026, 3, 15); // 15 Apr 2026
    expect(isAtLeast18('2008-04-15', ref)).toBe(true);
    expect(isAtLeast18('2008-04-16', ref)).toBe(false);
    expect(isAtLeast18('1994-03-14', ref)).toBe(true);
    expect(isAtLeast18('2015-01-01', ref)).toBe(false);
  });
});

describe('birth time & confidence validation', () => {
  it('requires null when timeConfidence is unknown', () => {
    expect(isValidBirthTime(null, 'unknown')).toBe(true);
    expect(isValidBirthTime('06:20', 'unknown')).toBe(false);
  });

  it('requires valid HH:mm for exact and approximate', () => {
    expect(isValidBirthTime('06:20', 'exact')).toBe(true);
    expect(isValidBirthTime('23:59', 'approximate')).toBe(true);
    expect(isValidBirthTime('24:00', 'exact')).toBe(false);
    expect(isValidBirthTime('12:60', 'exact')).toBe(false);
    expect(isValidBirthTime(null, 'exact')).toBe(false);
  });
});

describe('validateProfileFields', () => {
  const ref = new Date(2026, 3, 15);

  it('accepts a complete valid profile and normalizes unknown time to null', () => {
    const res = validateProfileFields(
      {
        name: '  Ananya  ',
        birthDate: '1994-03-14',
        birthTime: '06:20',
        timeConfidence: 'unknown',
        birthPlace: SAMPLE_PLACE,
        situation: 'career',
        contextAnswers: [0, 2, 0],
        note: '  Moving to Pune next year  ',
      },
      ref
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.name).toBe('Ananya');
      expect(res.data.birthTime).toBeNull();
      expect(res.data.note).toBe('Moving to Pune next year');
    }
  });

  it('rejects users under 18', () => {
    const res = validateProfileFields(
      {
        name: 'Aarav',
        birthDate: '2010-06-10',
        birthTime: '09:00',
        timeConfidence: 'exact',
        birthPlace: SAMPLE_PLACE,
        situation: 'career',
        contextAnswers: [0, 0, 0],
        note: '',
      },
      ref
    );
    expect(res.ok).toBe(false);
  });

  it('rejects missing birthPlace or invalid coordinates', () => {
    const res = validateProfileFields(
      {
        name: 'Ananya',
        birthDate: '1994-03-14',
        birthTime: '06:20',
        timeConfidence: 'exact',
        birthPlace: {...SAMPLE_PLACE, lat: 120},
        situation: 'career',
        contextAnswers: [0, 2, 0],
        note: '',
      },
      ref
    );
    expect(res.ok).toBe(false);
  });
});

describe('display formatters', () => {
  it('formats birth date, time with confidence, and place cleanly', () => {
    expect(formatBirthDateDisplay('1994-03-14')).toBe('14 Mar 1994');
    expect(formatBirthTimeDisplay('06:20', 'exact')).toBe('6:20 AM');
    expect(formatBirthTimeDisplay('18:05', 'approximate')).toBe('~6:05 PM');
    expect(formatBirthTimeDisplay(null, 'unknown')).toBe('Birth time unknown');
    expect(formatBirthPlaceDisplay(SAMPLE_PLACE)).toBe('Bengaluru, Karnataka');
  });
});
