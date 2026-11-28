import type {BirthChartApiResponse, TimeConfidence} from './divtara';

export type SignName =
  | 'Aries'
  | 'Taurus'
  | 'Gemini'
  | 'Cancer'
  | 'Leo'
  | 'Virgo'
  | 'Libra'
  | 'Scorpio'
  | 'Sagittarius'
  | 'Capricorn'
  | 'Aquarius'
  | 'Pisces';

export type PlanetKey =
  | 'Sun'
  | 'Moon'
  | 'Mars'
  | 'Mercury'
  | 'Jupiter'
  | 'Venus'
  | 'Saturn'
  | 'Rahu'
  | 'Ketu';

export type PlanetCode = 'Su' | 'Mo' | 'Ma' | 'Me' | 'Ju' | 'Ve' | 'Sa' | 'Ra' | 'Ke';

export type FactConfidence = 'high' | 'low';

export interface ChartInput {
  birthDate: string; // YYYY-MM-DD
  birthTime: string | null; // HH:mm or null when unknown
  timeConfidence: TimeConfidence;
  lat: number;
  lng: number;
  asOfDate?: string; // Optional YYYY-MM-DD or ISO UTC timestamp (defaults to current UTC date)
}

export interface TimezoneResolution {
  ianaTimezone: string;
  localDateTimeIso: string;
  utcDateTimeIso: string;
  utcOffsetMinutes: number;
  utcOffsetFormatted: string;
  usedDefaultNoon: boolean;
}

export interface NakshatraInfo {
  index: number; // 1..27
  name: string;
  lord: PlanetKey;
  pada: 1 | 2 | 3 | 4;
  elapsedFraction: number; // 0..1 within the nakshatra
}

export interface PlanetPosition {
  key: PlanetKey;
  code: PlanetCode;
  tropicalLongitude: number; // 0..360
  siderealLongitude: number; // 0..360
  signIndex: number; // 0..11
  sign: SignName;
  degreeInSign: number; // 0..30
  degreeFormatted: string; // e.g. "29°26'"
  speedDegPerDay: number;
  retrograde: boolean;
  house: number; // 1..12 (whole-sign)
  houseConfidence: FactConfidence;
  nakshatra: NakshatraInfo;
}

export interface AscendantInfo {
  tropicalLongitude: number;
  siderealLongitude: number;
  signIndex: number; // 0..11
  sign: SignName;
  degreeInSign: number;
  degreeFormatted: string;
  lord: PlanetKey;
  confidence: FactConfidence;
}

export interface HouseInfo {
  house: number; // 1..12
  signIndex: number; // 0..11
  sign: SignName;
  lord: PlanetKey;
  planets: PlanetKey[];
  confidence: FactConfidence;
}

export interface DashaPeriod {
  level: 'mahadasha' | 'antardasha' | 'pratyantardasha';
  lord: PlanetKey;
  mahaLord: PlanetKey;
  antarLord?: PlanetKey;
  pratyantarLord?: PlanetKey;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startIso: string;
  endIso: string;
  durationYears: number;
  isCurrent: boolean;
}

export interface DashaSummary {
  yearLengthDays: number; // 365.25
  cycleTotalYears: number; // 120
  birthNakshatra: string;
  birthBalanceLord: PlanetKey;
  birthBalanceYears: number;
  currentMahadasha: DashaPeriod;
  nextMahadashas: DashaPeriod[]; // next 3
  currentAntardasha: DashaPeriod;
  nextAntardashas: DashaPeriod[]; // next 3
  currentPratyantardasha: DashaPeriod;
  nextPratyantardashas: DashaPeriod[]; // next 3
  fullMahadashaTimeline: DashaPeriod[]; // complete 120-year span from birth
}

export interface TransitIngress {
  planet: 'Jupiter' | 'Saturn' | 'Rahu' | 'Ketu';
  date: string; // YYYY-MM-DD
  dateIso: string;
  fromSign: SignName;
  toSign: SignName;
  toSignIndex: number;
  natalHouse: number; // 1..12
  natalHouseConfidence: FactConfidence;
  direction: 'direct' | 'retrograde';
}

export interface PlanetTransitSummary {
  planet: 'Jupiter' | 'Saturn' | 'Rahu' | 'Ketu';
  currentSign: SignName;
  currentSignIndex: number;
  currentDegreeInSign: number;
  currentNatalHouse: number;
  natalHouseConfidence: FactConfidence;
  retrograde: boolean;
  ingressesNext24Months: TransitIngress[];
}

export interface SadeSatiPhase {
  phase: 'rising' | 'peak' | 'setting';
  sign: SignName;
  houseFromMoon: 12 | 1 | 2;
  startDate: string;
  endDate: string;
}

export interface SadeSatiSummary {
  active: boolean;
  currentPhase: 'rising' | 'peak' | 'setting' | 'none';
  natalMoonSign: SignName;
  saturnCurrentSign: SignName;
  houseFromNatalMoon: number; // 1..12
  cycleStartDate: string | null;
  cycleEndDate: string | null;
  phases: SadeSatiPhase[];
}

export interface TaraBalaInfo {
  count: number; // 1..27
  taraNumber: number; // 1..9
  name: string;
  quality: 'supportive' | 'needs care';
  guidanceTag: string;
}

export interface DailyMoonMetrics {
  date: string; // YYYY-MM-DD
  moonSiderealLongitude: number;
  moonSign: SignName;
  moonSignIndex: number;
  moonDegreeInSign: number;
  nakshatra: NakshatraInfo;
  taraBala: TaraBalaInfo;
  chandrashtama: boolean;
  houseFromNatalMoon: number; // 1..12
}

export interface LifePathInfo {
  number: number; // 1..9, 11, 22, 33
  isMasterNumber: boolean;
  rawSum: number;
  reductionSteps: number[];
}

export interface ChartFact {
  id: string;
  category:
    | 'meta'
    | 'ascendant'
    | 'planet'
    | 'house'
    | 'moon'
    | 'dasha'
    | 'transit'
    | 'sade_sati'
    | 'daily'
    | 'numerology';
  label: string;
  value: string | number | boolean | null;
  unit?: string;
  confidence: FactConfidence;
  houseBased: boolean;
  details?: Record<string, string | number | boolean | null>;
}

export interface ChartResult {
  engineVersion: string;
  computedAt: string;
  asOfDate: string;
  inputHash: string;
  input: {
    birthDate: string;
    birthTime: string | null;
    timeConfidence: TimeConfidence;
    lat: number;
    lng: number;
  };
  timezone: TimezoneResolution;
  ayanamsa: {
    system: 'Lahiri';
    degrees: number;
    formatted: string;
    nutationArcsec: number;
  };
  ascendant: AscendantInfo;
  planets: Record<PlanetKey, PlanetPosition>;
  planetList: PlanetPosition[];
  houses: HouseInfo[];
  moonNakshatra: NakshatraInfo;
  dasha: DashaSummary;
  transits: {
    windowStart: string;
    windowEnd: string;
    planets: PlanetTransitSummary[];
    sadeSati: SadeSatiSummary;
  };
  daily: DailyMoonMetrics;
  lifePath: LifePathInfo;
  wheel: BirthChartApiResponse;
  chartFacts: Record<string, ChartFact>;
}

export interface SelfCheckFailure {
  index: number;
  birthDate: string;
  reason: string;
}

export interface SelfCheckReport {
  totalRuns: number;
  passed: number;
  failed: number;
  durationMs: number;
  checks: {
    ketuOppositeRahu: {passed: number; failed: number};
    dashaCycle120Years: {passed: number; failed: number};
    housesInOrder: {passed: number; failed: number};
    noMissingFields: {passed: number; failed: number};
  };
  failures: SelfCheckFailure[];
}
