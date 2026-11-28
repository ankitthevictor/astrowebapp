import type {PlanetCode, PlanetKey, SignName} from '../../src/types/chart.ts';

export const ENGINE_VERSION = '1.0.0-lahiri-ae';

export const SIGNS: readonly SignName[] = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const;

export const SIGN_CODES: readonly string[] = [
  'Ari',
  'Tau',
  'Gem',
  'Can',
  'Leo',
  'Vir',
  'Lib',
  'Sco',
  'Sag',
  'Cap',
  'Aqu',
  'Pis',
] as const;

export const SIGN_LORDS: readonly PlanetKey[] = [
  'Mars', // Aries
  'Venus', // Taurus
  'Mercury', // Gemini
  'Moon', // Cancer
  'Sun', // Leo
  'Mercury', // Virgo
  'Venus', // Libra
  'Mars', // Scorpio
  'Jupiter', // Sagittarius
  'Saturn', // Capricorn
  'Saturn', // Aquarius
  'Jupiter', // Pisces
] as const;

export const PLANET_ORDER: readonly PlanetKey[] = [
  'Sun',
  'Moon',
  'Mars',
  'Mercury',
  'Jupiter',
  'Venus',
  'Saturn',
  'Rahu',
  'Ketu',
] as const;

export const PLANET_CODES: Record<PlanetKey, PlanetCode> = {
  Sun: 'Su',
  Moon: 'Mo',
  Mars: 'Ma',
  Mercury: 'Me',
  Jupiter: 'Ju',
  Venus: 'Ve',
  Saturn: 'Sa',
  Rahu: 'Ra',
  Ketu: 'Ke',
};

export const PLANET_WHEEL_COLORS: Record<PlanetKey, string> = {
  Sun: '#F2A93B',
  Moon: '#E5E7FF',
  Mars: '#F08A8A',
  Mercury: '#6AD1A5',
  Jupiter: '#F2A93B',
  Venus: '#F4C9B8',
  Saturn: '#9FA6DF',
  Rahu: '#9FA6DF',
  Ketu: '#C9CCE8',
};

export const VIMSHOTTARI_ORDER: readonly PlanetKey[] = [
  'Ketu',
  'Venus',
  'Sun',
  'Moon',
  'Mars',
  'Rahu',
  'Jupiter',
  'Saturn',
  'Mercury',
] as const;

export const VIMSHOTTARI_YEARS: Record<PlanetKey, number> = {
  Ketu: 7,
  Venus: 20,
  Sun: 6,
  Moon: 10,
  Mars: 7,
  Rahu: 18,
  Jupiter: 16,
  Saturn: 19,
  Mercury: 17,
};

export const VIMSHOTTARI_TOTAL_YEARS = 120;
export const DASHA_YEAR_DAYS = 365.25;
export const MS_PER_DAY = 86_400_000;
export const MS_PER_DASHA_YEAR = DASHA_YEAR_DAYS * MS_PER_DAY;

export interface NakshatraDefinition {
  index: number; // 1..27
  name: string;
  lord: PlanetKey;
}

export const NAKSHATRAS: readonly NakshatraDefinition[] = [
  {index: 1, name: 'Ashwini', lord: 'Ketu'},
  {index: 2, name: 'Bharani', lord: 'Venus'},
  {index: 3, name: 'Krittika', lord: 'Sun'},
  {index: 4, name: 'Rohini', lord: 'Moon'},
  {index: 5, name: 'Mrigashira', lord: 'Mars'},
  {index: 6, name: 'Ardra', lord: 'Rahu'},
  {index: 7, name: 'Punarvasu', lord: 'Jupiter'},
  {index: 8, name: 'Pushya', lord: 'Saturn'},
  {index: 9, name: 'Ashlesha', lord: 'Mercury'},
  {index: 10, name: 'Magha', lord: 'Ketu'},
  {index: 11, name: 'Purva Phalguni', lord: 'Venus'},
  {index: 12, name: 'Uttara Phalguni', lord: 'Sun'},
  {index: 13, name: 'Hasta', lord: 'Moon'},
  {index: 14, name: 'Chitra', lord: 'Mars'},
  {index: 15, name: 'Swati', lord: 'Rahu'},
  {index: 16, name: 'Vishakha', lord: 'Jupiter'},
  {index: 17, name: 'Anuradha', lord: 'Saturn'},
  {index: 18, name: 'Jyeshtha', lord: 'Mercury'},
  {index: 19, name: 'Mula', lord: 'Ketu'},
  {index: 20, name: 'Purva Ashadha', lord: 'Venus'},
  {index: 21, name: 'Uttara Ashadha', lord: 'Sun'},
  {index: 22, name: 'Shravana', lord: 'Moon'},
  {index: 23, name: 'Dhanishta', lord: 'Mars'},
  {index: 24, name: 'Shatabhisha', lord: 'Rahu'},
  {index: 25, name: 'Purva Bhadrapada', lord: 'Jupiter'},
  {index: 26, name: 'Uttara Bhadrapada', lord: 'Saturn'},
  {index: 27, name: 'Revati', lord: 'Mercury'},
] as const;

export interface TaraBalaDefinition {
  taraNumber: number; // 1..9
  name: string;
  quality: 'supportive' | 'needs care';
  guidanceTag: string;
}

export const TARA_BALA_TABLE: readonly TaraBalaDefinition[] = [
  {taraNumber: 1, name: 'Janma', quality: 'needs care', guidanceTag: 'Pause and reflect before rushing'},
  {taraNumber: 2, name: 'Sampat', quality: 'supportive', guidanceTag: 'Steady progress on practical goals'},
  {taraNumber: 3, name: 'Vipat', quality: 'needs care', guidanceTag: 'Double-check details and commitments'},
  {taraNumber: 4, name: 'Kshema', quality: 'supportive', guidanceTag: 'Calm, settled pace for conversations'},
  {taraNumber: 5, name: 'Pratyak', quality: 'needs care', guidanceTag: 'Allow extra buffer for small delays'},
  {taraNumber: 6, name: 'Sadhana', quality: 'supportive', guidanceTag: 'Supportive for focused, steady effort'},
  {taraNumber: 7, name: 'Naidhana', quality: 'needs care', guidanceTag: 'Keep stakes low and avoid hasty calls'},
  {taraNumber: 8, name: 'Mitra', quality: 'supportive', guidanceTag: 'Helpful for outreach and collaboration'},
  {taraNumber: 9, name: 'Parama Mitra', quality: 'supportive', guidanceTag: 'Clear momentum for planned steps'},
] as const;

export function norm360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

export function signedAngleDiff(afterDeg: number, beforeDeg: number): number {
  let d = afterDeg - beforeDeg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

export function signIndexFromLongitude(longitude: number): number {
  return Math.floor(norm360(longitude) / 30) % 12;
}

export function degreeInSignFromLongitude(longitude: number): number {
  return norm360(longitude) % 30;
}

export function formatDegMin(deg: number): string {
  const positive = Math.max(0, deg);
  let whole = Math.floor(positive);
  let minutes = Math.round((positive - whole) * 60);
  if (minutes === 60) {
    whole += 1;
    minutes = 0;
  }
  return `${whole}°${String(minutes).padStart(2, '0')}'`;
}

export function formatDegMinSec(deg: number): string {
  const positive = Math.max(0, deg);
  let whole = Math.floor(positive);
  const remMin = (positive - whole) * 60;
  let minutes = Math.floor(remMin);
  let seconds = Math.round((remMin - minutes) * 60);
  if (seconds === 60) {
    minutes += 1;
    seconds = 0;
  }
  if (minutes === 60) {
    whole += 1;
    minutes = 0;
  }
  return `${whole}°${String(minutes).padStart(2, '0')}'${String(seconds).padStart(2, '0')}"`;
}

export function roundTo(value: number, decimals = 4): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
