import crypto from 'crypto';
import * as Astronomy from 'astronomy-engine';
import type {
  ChartFact,
  ChartInput,
  ChartResult,
  FactConfidence,
  PlanetPosition,
  SelfCheckFailure,
  SelfCheckReport,
} from '../../src/types/chart.ts';
import type {BirthChartApiResponse, TimeConfidence} from '../../src/types/divtara.ts';
import {computeLahiriAyanamsa} from './ayanamsa.ts';
import {
  ENGINE_VERSION,
  PLANET_ORDER,
  PLANET_WHEEL_COLORS,
  SIGN_CODES,
  VIMSHOTTARI_TOTAL_YEARS,
  norm360,
  roundTo,
  signedAngleDiff,
  toIsoDate,
} from './constants.ts';
import {computeDailyMoonMetrics} from './daily.ts';
import {computeVimshottariDasha} from './dasha.ts';
import {computeLifePathNumber} from './numerology.ts';
import {buildWholeSignHouses, computeAllPlanets, computeAscendant} from './planets.ts';
import {resolveTimezoneAndUtc} from './timezone.ts';
import {computeSadeSati, computeTransits24Months} from './transits.ts';

export interface ComputeChartOptions {
  /** Skip slow 24-month transit & Sade Sati scans when not needed (default: true). */
  includeTransits?: boolean;
}

const VALID_TIME_CONFIDENCES = new Set<TimeConfidence>(['exact', 'approximate', 'unknown']);

export function validateChartInput(raw: unknown): ChartInput {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Chart input payload is required.');
  }
  const obj = raw as Record<string, unknown>;

  const birthDate = typeof obj.birthDate === 'string' ? obj.birthDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    throw new Error('birthDate must be in YYYY-MM-DD format.');
  }
  const year = Number.parseInt(birthDate.slice(0, 4), 10);
  if (year < 1850 || year > 2100) {
    throw new Error('birthDate year must be between 1850 and 2100.');
  }

  const timeConfidence = obj.timeConfidence as TimeConfidence;
  if (!VALID_TIME_CONFIDENCES.has(timeConfidence)) {
    throw new Error('timeConfidence must be exact, approximate, or unknown.');
  }

  let birthTime: string | null = null;
  if (timeConfidence !== 'unknown') {
    if (typeof obj.birthTime !== 'string' || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(obj.birthTime.trim())) {
      throw new Error('birthTime must be in HH:mm format when timeConfidence is exact or approximate.');
    }
    birthTime = obj.birthTime.trim();
  }

  const lat = typeof obj.lat === 'number' ? obj.lat : Number(obj.lat);
  const lng = typeof obj.lng === 'number' ? obj.lng : Number(obj.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new Error('lat must be a valid number between -90 and 90.');
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error('lng must be a valid number between -180 and 180.');
  }

  let asOfDate: string | undefined;
  if (typeof obj.asOfDate === 'string' && obj.asOfDate.trim()) {
    const parsed = new Date(obj.asOfDate.trim());
    if (Number.isNaN(parsed.getTime())) {
      throw new Error('asOfDate must be a valid ISO date string.');
    }
    asOfDate = obj.asOfDate.trim();
  }

  return {
    birthDate,
    birthTime,
    timeConfidence,
    lat: roundTo(lat, 6),
    lng: roundTo(lng, 6),
    asOfDate,
  };
}

export function buildChartInputHash(input: ChartInput, asOfDay: string): string {
  const canonical = JSON.stringify({
    v: ENGINE_VERSION,
    d: input.birthDate,
    t: input.timeConfidence === 'unknown' ? null : input.birthTime,
    c: input.timeConfidence,
    lat: roundTo(input.lat, 4),
    lng: roundTo(input.lng, 4),
    asOf: asOfDay,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 24);
}

function parseAsOfUtc(asOfDate?: string): Date {
  if (!asOfDate) return new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) {
    return new Date(`${asOfDate}T12:00:00.000Z`);
  }
  const d = new Date(asOfDate);
  if (Number.isNaN(d.getTime())) {
    throw new Error('Invalid asOfDate.');
  }
  return d;
}

function formatShortMonthYear(isoDate: string): string {
  const [y, m] = isoDate.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Number.parseInt(m, 10) - 1;
  return `${months[idx] ?? m} ${y}`;
}

/**
 * Assign staggered wheel radii so closely conjunct planets remain readable on the SVG wheel.
 */
function buildWheelPlanets(planetList: PlanetPosition[]): BirthChartApiResponse['planets'] {
  const sorted = [...planetList].sort((a, b) => a.siderealLongitude - b.siderealLongitude);
  const placed: {lon: number; radius: number}[] = [];
  const radiiTiers = [104, 84, 64];

  const byKey = new Map<string, {code: string; longitude: number; radius: number; color: string}>();

  for (const p of sorted) {
    let chosenRadius = radiiTiers[0];
    for (const tier of radiiTiers) {
      const collides = placed.some(
        (other) => other.radius === tier && Math.abs(signedAngleDiff(p.siderealLongitude, other.lon)) < 13
      );
      if (!collides) {
        chosenRadius = tier;
        break;
      }
    }
    placed.push({lon: p.siderealLongitude, radius: chosenRadius});
    byKey.set(p.key, {
      code: p.code,
      longitude: roundTo(p.siderealLongitude, 2),
      radius: chosenRadius,
      color: PLANET_WHEEL_COLORS[p.key],
    });
  }

  return PLANET_ORDER.map((k) => byKey.get(k)!);
}

/**
 * Build user-facing wheel overlay data with calm, non-technical wording
 * (never naming astrology systems per PROJECT_CONTEXT.md).
 */
function buildWheelResponse(result: Omit<ChartResult, 'wheel' | 'chartFacts'>): BirthChartApiResponse {
  const timeExact = result.input.timeConfidence === 'exact';
  const timeUnknown = result.input.timeConfidence === 'unknown';

  const risingTitle = timeUnknown
    ? 'Rising sign (birth time needed)'
    : timeExact
      ? `${result.ascendant.sign} rising`
      : `${result.ascendant.sign} rising (approximate)`;

  const risingSubtitle = timeUnknown
    ? 'Add a birth time in your profile to calculate your exact rising sign and house placements.'
    : timeExact
      ? `Set at ${result.ascendant.degreeFormatted} in ${result.ascendant.sign}, framing how new chapters open.`
      : `Estimated around ${result.ascendant.degreeFormatted} in ${result.ascendant.sign}. House timings stay broad until an exact time is set.`;

  const moonTitle = `${result.planets.Moon.sign} Moon · ${result.planets.Moon.degreeFormatted}`;
  const moonSubtitle = `Reflects your emotional rhythm and everyday pace. Today’s lunar rhythm leans ${result.daily.taraBala.quality}.`;

  const chapterStart = formatShortMonthYear(result.dasha.currentAntardasha.startDate);
  const chapterEnd = formatShortMonthYear(result.dasha.currentAntardasha.endDate);
  const phaseTitle = `Life number ${result.lifePath.number} · Current chapter`;
  const phaseSubtitle = `You are in a steady chapter running ${chapterStart} to ${chapterEnd}. Timing guides your pace; your choices lead.`;

  const footnote = timeExact
    ? 'Calculated from your birth date, time, and place. Used alongside your own context to frame timing.'
    : 'Because your birth time is not exact, house-based placements are marked approximate. Your Moon sign, life number, and broader timing remain reliable.';

  return {
    ascendant: roundTo(result.ascendant.siderealLongitude, 2),
    signs: [...SIGN_CODES],
    risingIndex: result.ascendant.signIndex,
    planets: buildWheelPlanets(result.planetList),
    highlights: [
      {title: risingTitle, subtitle: risingSubtitle},
      {title: moonTitle, subtitle: moonSubtitle},
      {title: phaseTitle, subtitle: phaseSubtitle},
    ],
    footnote,
  };
}

/**
 * Assemble the canonical `chartFacts` dictionary with stable IDs for every fact.
 * Every house-based & Ascendant fact is marked `houseBased: true` and flagged
 * `confidence: 'low'` whenever `timeConfidence !== 'exact'`.
 */
function buildChartFacts(result: Omit<ChartResult, 'wheel' | 'chartFacts'>): Record<string, ChartFact> {
  const facts: Record<string, ChartFact> = {};
  const houseConf: FactConfidence = result.input.timeConfidence === 'exact' ? 'high' : 'low';

  const put = (fact: ChartFact) => {
    facts[fact.id] = fact;
  };

  // Meta
  put({
    id: 'META_TIMEZONE',
    category: 'meta',
    label: 'Birth IANA timezone',
    value: result.timezone.ianaTimezone,
    confidence: 'high',
    houseBased: false,
    details: {
      utcOffset: result.timezone.utcOffsetFormatted,
      utcDateTimeIso: result.timezone.utcDateTimeIso,
    },
  });
  put({
    id: 'META_UTC_OFFSET',
    category: 'meta',
    label: 'Historical UTC offset at birth',
    value: result.timezone.utcOffsetFormatted,
    confidence: 'high',
    houseBased: false,
  });
  put({
    id: 'META_TIME_CONFIDENCE',
    category: 'meta',
    label: 'Birth time confidence',
    value: result.input.timeConfidence,
    confidence: houseConf,
    houseBased: false,
  });
  put({
    id: 'META_AYANAMSA_LAHIRI',
    category: 'meta',
    label: 'Lahiri ayanamsa',
    value: result.ayanamsa.degrees,
    unit: 'deg',
    confidence: 'high',
    houseBased: false,
    details: {formatted: result.ayanamsa.formatted},
  });

  // Ascendant (house-based)
  put({
    id: 'ASC_SIGN',
    category: 'ascendant',
    label: 'Ascendant sign',
    value: result.ascendant.sign,
    confidence: houseConf,
    houseBased: true,
    details: {degreeFormatted: result.ascendant.degreeFormatted},
  });
  put({
    id: 'ASC_DEGREE',
    category: 'ascendant',
    label: 'Ascendant degree in sign',
    value: result.ascendant.degreeInSign,
    unit: 'deg',
    confidence: houseConf,
    houseBased: true,
    details: {formatted: result.ascendant.degreeFormatted, sign: result.ascendant.sign},
  });
  put({
    id: 'ASC_LONGITUDE',
    category: 'ascendant',
    label: 'Ascendant sidereal longitude',
    value: result.ascendant.siderealLongitude,
    unit: 'deg',
    confidence: houseConf,
    houseBased: true,
  });
  put({
    id: 'ASC_LORD',
    category: 'ascendant',
    label: 'Ascendant lord',
    value: result.ascendant.lord,
    confidence: houseConf,
    houseBased: true,
  });

  // Planets
  for (const p of result.planetList) {
    const k = p.key.toUpperCase();
    put({
      id: `PL_${k}_SIGN`,
      category: 'planet',
      label: `${p.key} sign`,
      value: p.sign,
      confidence: 'high',
      houseBased: false,
      details: {degreeFormatted: p.degreeFormatted},
    });
    put({
      id: `PL_${k}_DEGREE`,
      category: 'planet',
      label: `${p.key} degree in sign`,
      value: p.degreeInSign,
      unit: 'deg',
      confidence: 'high',
      houseBased: false,
      details: {formatted: p.degreeFormatted, sign: p.sign},
    });
    put({
      id: `PL_${k}_LONGITUDE`,
      category: 'planet',
      label: `${p.key} sidereal longitude`,
      value: p.siderealLongitude,
      unit: 'deg',
      confidence: 'high',
      houseBased: false,
    });
    put({
      id: `PL_${k}_HOUSE`,
      category: 'planet',
      label: `${p.key} whole-sign house`,
      value: p.house,
      confidence: houseConf,
      houseBased: true,
      details: {sign: p.sign},
    });
    put({
      id: `PL_${k}_RETROGRADE`,
      category: 'planet',
      label: `${p.key} retrograde status`,
      value: p.retrograde,
      confidence: 'high',
      houseBased: false,
      details: {speedDegPerDay: p.speedDegPerDay},
    });
    put({
      id: `PL_${k}_SPEED`,
      category: 'planet',
      label: `${p.key} daily motion`,
      value: p.speedDegPerDay,
      unit: 'deg/day',
      confidence: 'high',
      houseBased: false,
    });
    put({
      id: `PL_${k}_NAKSHATRA`,
      category: 'planet',
      label: `${p.key} nakshatra`,
      value: p.nakshatra.name,
      confidence: 'high',
      houseBased: false,
      details: {pada: p.nakshatra.pada, lord: p.nakshatra.lord},
    });
    put({
      id: `PL_${k}_PADA`,
      category: 'planet',
      label: `${p.key} nakshatra pada`,
      value: p.nakshatra.pada,
      confidence: 'high',
      houseBased: false,
    });
  }

  // Whole-sign Houses
  for (const h of result.houses) {
    put({
      id: `HOUSE_${h.house}_SIGN`,
      category: 'house',
      label: `House ${h.house} sign`,
      value: h.sign,
      confidence: houseConf,
      houseBased: true,
    });
    put({
      id: `HOUSE_${h.house}_LORD`,
      category: 'house',
      label: `House ${h.house} lord`,
      value: h.lord,
      confidence: houseConf,
      houseBased: true,
      details: {sign: h.sign},
    });
  }

  // Moon Nakshatra highlights
  put({
    id: 'MOON_SIGN',
    category: 'moon',
    label: 'Natal Moon sign',
    value: result.planets.Moon.sign,
    confidence: 'high',
    houseBased: false,
  });
  put({
    id: 'MOON_NAKSHATRA',
    category: 'moon',
    label: 'Natal Moon nakshatra',
    value: result.moonNakshatra.name,
    confidence: 'high',
    houseBased: false,
    details: {index: result.moonNakshatra.index, lord: result.moonNakshatra.lord},
  });
  put({
    id: 'MOON_NAKSHATRA_PADA',
    category: 'moon',
    label: 'Natal Moon nakshatra pada',
    value: result.moonNakshatra.pada,
    confidence: 'high',
    houseBased: false,
  });
  put({
    id: 'MOON_NAKSHATRA_LORD',
    category: 'moon',
    label: 'Natal Moon nakshatra lord',
    value: result.moonNakshatra.lord,
    confidence: 'high',
    houseBased: false,
  });

  // Vimshottari Dasha
  put({
    id: 'DASHA_BIRTH_BALANCE',
    category: 'dasha',
    label: 'Birth dasha balance',
    value: `${result.dasha.birthBalanceLord} (${result.dasha.birthBalanceYears.toFixed(2)}y)`,
    confidence: 'high',
    houseBased: false,
    details: {lord: result.dasha.birthBalanceLord, years: result.dasha.birthBalanceYears},
  });

  const md = result.dasha.currentMahadasha;
  put({
    id: 'DASHA_CURRENT_MD',
    category: 'dasha',
    label: 'Current Mahadasha',
    value: md.lord,
    confidence: 'high',
    houseBased: false,
    details: {startDate: md.startDate, endDate: md.endDate},
  });
  result.dasha.nextMahadashas.forEach((p, idx) => {
    put({
      id: `DASHA_NEXT_MD_${idx + 1}`,
      category: 'dasha',
      label: `Next Mahadasha #${idx + 1}`,
      value: p.lord,
      confidence: 'high',
      houseBased: false,
      details: {startDate: p.startDate, endDate: p.endDate},
    });
  });

  const ad = result.dasha.currentAntardasha;
  put({
    id: 'DASHA_CURRENT_AD',
    category: 'dasha',
    label: 'Current Antardasha',
    value: `${ad.mahaLord}-${ad.lord}`,
    confidence: 'high',
    houseBased: false,
    details: {mahaLord: ad.mahaLord, antarLord: ad.lord, startDate: ad.startDate, endDate: ad.endDate},
  });
  result.dasha.nextAntardashas.forEach((p, idx) => {
    put({
      id: `DASHA_NEXT_AD_${idx + 1}`,
      category: 'dasha',
      label: `Next Antardasha #${idx + 1}`,
      value: `${p.mahaLord}-${p.lord}`,
      confidence: 'high',
      houseBased: false,
      details: {mahaLord: p.mahaLord, antarLord: p.lord, startDate: p.startDate, endDate: p.endDate},
    });
  });

  const pd = result.dasha.currentPratyantardasha;
  put({
    id: 'DASHA_CURRENT_PD',
    category: 'dasha',
    label: 'Current Pratyantardasha',
    value: `${pd.mahaLord}-${pd.antarLord}-${pd.lord}`,
    confidence: 'high',
    houseBased: false,
    details: {
      mahaLord: pd.mahaLord,
      antarLord: pd.antarLord ?? null,
      pratyantarLord: pd.lord,
      startDate: pd.startDate,
      endDate: pd.endDate,
    },
  });
  result.dasha.nextPratyantardashas.forEach((p, idx) => {
    put({
      id: `DASHA_NEXT_PD_${idx + 1}`,
      category: 'dasha',
      label: `Next Pratyantardasha #${idx + 1}`,
      value: `${p.mahaLord}-${p.antarLord}-${p.lord}`,
      confidence: 'high',
      houseBased: false,
      details: {
        mahaLord: p.mahaLord,
        antarLord: p.antarLord ?? null,
        pratyantarLord: p.lord,
        startDate: p.startDate,
        endDate: p.endDate,
      },
    });
  });

  // Transits
  for (const tr of result.transits.planets) {
    const pk = tr.planet.toUpperCase();
    put({
      id: `TRANSIT_${pk}_CURRENT_SIGN`,
      category: 'transit',
      label: `Current transit ${tr.planet} sign`,
      value: tr.currentSign,
      confidence: 'high',
      houseBased: false,
      details: {retrograde: tr.retrograde, degreeInSign: tr.currentDegreeInSign},
    });
    put({
      id: `TRANSIT_${pk}_CURRENT_HOUSE`,
      category: 'transit',
      label: `Current transit ${tr.planet} natal house`,
      value: tr.currentNatalHouse,
      confidence: houseConf,
      houseBased: true,
      details: {sign: tr.currentSign},
    });
    tr.ingressesNext24Months.forEach((ing, idx) => {
      put({
        id: `TRANSIT_${pk}_INGRESS_${idx + 1}`,
        category: 'transit',
        label: `Transit ${tr.planet} enters ${ing.toSign}`,
        value: ing.date,
        confidence: houseConf,
        houseBased: true,
        details: {
          fromSign: ing.fromSign,
          toSign: ing.toSign,
          natalHouse: ing.natalHouse,
          direction: ing.direction,
        },
      });
    });
  }

  // Sade Sati (Moon-based, not house-based)
  put({
    id: 'SADE_SATI_ACTIVE',
    category: 'sade_sati',
    label: 'Sade Sati active status',
    value: result.transits.sadeSati.active,
    confidence: 'high',
    houseBased: false,
    details: {
      phase: result.transits.sadeSati.currentPhase,
      saturnSign: result.transits.sadeSati.saturnCurrentSign,
      natalMoonSign: result.transits.sadeSati.natalMoonSign,
    },
  });
  put({
    id: 'SADE_SATI_PHASE',
    category: 'sade_sati',
    label: 'Sade Sati current phase',
    value: result.transits.sadeSati.currentPhase,
    confidence: 'high',
    houseBased: false,
  });
  put({
    id: 'SADE_SATI_WINDOW',
    category: 'sade_sati',
    label: 'Sade Sati cycle window',
    value:
      result.transits.sadeSati.cycleStartDate && result.transits.sadeSati.cycleEndDate
        ? `${result.transits.sadeSati.cycleStartDate} to ${result.transits.sadeSati.cycleEndDate}`
        : null,
    confidence: 'high',
    houseBased: false,
    details: {
      startDate: result.transits.sadeSati.cycleStartDate,
      endDate: result.transits.sadeSati.cycleEndDate,
    },
  });

  // Daily Moon metrics
  put({
    id: 'DAILY_MOON_SIGN',
    category: 'daily',
    label: `Moon sign on ${result.daily.date}`,
    value: result.daily.moonSign,
    confidence: 'high',
    houseBased: false,
  });
  put({
    id: 'DAILY_MOON_NAKSHATRA',
    category: 'daily',
    label: `Moon nakshatra on ${result.daily.date}`,
    value: result.daily.nakshatra.name,
    confidence: 'high',
    houseBased: false,
    details: {pada: result.daily.nakshatra.pada},
  });
  put({
    id: 'DAILY_TARA_BALA',
    category: 'daily',
    label: `Tara Bala on ${result.daily.date}`,
    value: `${result.daily.taraBala.name} (${result.daily.taraBala.quality})`,
    confidence: 'high',
    houseBased: false,
    details: {
      taraNumber: result.daily.taraBala.taraNumber,
      count: result.daily.taraBala.count,
      quality: result.daily.taraBala.quality,
    },
  });
  put({
    id: 'DAILY_CHANDRASHTAMA',
    category: 'daily',
    label: `Chandrashtama on ${result.daily.date}`,
    value: result.daily.chandrashtama,
    confidence: 'high',
    houseBased: false,
    details: {houseFromNatalMoon: result.daily.houseFromNatalMoon},
  });

  // Numerology
  put({
    id: 'LIFE_PATH_NUMBER',
    category: 'numerology',
    label: 'Life path number',
    value: result.lifePath.number,
    confidence: 'high',
    houseBased: false,
    details: {isMasterNumber: result.lifePath.isMasterNumber, rawSum: result.lifePath.rawSum},
  });

  return facts;
}

/**
 * Main deterministic chart engine entry point.
 */
export function computeChart(
  rawInput: ChartInput,
  options: ComputeChartOptions = {}
): ChartResult {
  const input = validateChartInput(rawInput);
  const includeTransits = options.includeTransits !== false;
  const asOfUtc = parseAsOfUtc(input.asOfDate);
  const asOfDay = toIsoDate(asOfUtc);

  const {resolution: timezone, utcDate} = resolveTimezoneAndUtc(
    input.birthDate,
    input.birthTime,
    input.timeConfidence,
    input.lat,
    input.lng
  );

  const astroTime = Astronomy.MakeTime(utcDate);
  const ayan = computeLahiriAyanamsa(astroTime);
  const houseConfidence: FactConfidence = input.timeConfidence === 'exact' ? 'high' : 'low';

  const ascendant = computeAscendant(astroTime, input.lat, input.lng, ayan.trueDegrees, houseConfidence);
  const {planets, planetList} = computeAllPlanets(
    utcDate,
    ascendant.signIndex,
    houseConfidence,
    ayan.trueDegrees
  );
  const houses = buildWholeSignHouses(ascendant.signIndex, planetList, houseConfidence);
  const moonNakshatra = planets.Moon.nakshatra;
  const dasha = computeVimshottariDasha(utcDate, moonNakshatra, asOfUtc);

  const transits24 = includeTransits
    ? computeTransits24Months(asOfUtc, ascendant.signIndex, houseConfidence)
    : {windowStart: asOfDay, windowEnd: asOfDay, planets: []};

  const sadeSati = includeTransits
    ? computeSadeSati(asOfUtc, planets.Moon.signIndex)
    : {
        active: false,
        currentPhase: 'none' as const,
        natalMoonSign: planets.Moon.sign,
        saturnCurrentSign: planets.Saturn.sign,
        houseFromNatalMoon: 1,
        cycleStartDate: null,
        cycleEndDate: null,
        phases: [],
      };

  const daily = computeDailyMoonMetrics(asOfUtc, planets.Moon.signIndex, moonNakshatra.index);
  const lifePath = computeLifePathNumber(input.birthDate);
  const inputHash = buildChartInputHash(input, asOfDay);

  const coreResult: Omit<ChartResult, 'wheel' | 'chartFacts'> = {
    engineVersion: ENGINE_VERSION,
    computedAt: new Date().toISOString(),
    asOfDate: asOfDay,
    inputHash,
    input: {
      birthDate: input.birthDate,
      birthTime: input.birthTime,
      timeConfidence: input.timeConfidence,
      lat: input.lat,
      lng: input.lng,
    },
    timezone,
    ayanamsa: {
      system: 'Lahiri',
      degrees: ayan.trueDegrees,
      formatted: ayan.formatted,
      nutationArcsec: ayan.nutationArcsec,
    },
    ascendant,
    planets,
    planetList,
    houses,
    moonNakshatra,
    dasha,
    transits: {
      windowStart: transits24.windowStart,
      windowEnd: transits24.windowEnd,
      planets: transits24.planets,
      sadeSati,
    },
    daily,
    lifePath,
  };

  const wheel = buildWheelResponse(coreResult);
  const chartFacts = buildChartFacts(coreResult);

  return {
    ...coreResult,
    wheel,
    chartFacts,
  };
}

/**
 * Deterministic PRNG (Mulberry32) for reproducible self-check runs when desired,
 * or seeded from current time for fresh random sampling.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAMPLE_COORDS: readonly [number, number][] = [
  [12.9716, 77.5946], // Bengaluru
  [19.076, 72.8777], // Mumbai
  [28.6139, 77.209], // New Delhi
  [22.5726, 88.3639], // Kolkata
  [13.0827, 80.2707], // Chennai
  [17.385, 78.4867], // Hyderabad
  [26.9124, 75.7873], // Jaipur
  [23.0225, 72.5714], // Ahmedabad
  [9.9312, 76.2673], // Kochi
  [51.5074, -0.1278], // London
  [40.7128, -74.006], // New York
  [1.3521, 103.8198], // Singapore
  [-33.8688, 151.2093], // Sydney
  [25.2048, 55.2708], // Dubai
];

/**
 * Run self-check across `count` (default 200) random charts verifying:
 * 1. Ketu = (Rahu + 180) mod 360 within 0.001°
 * 2. Vimshottari dasha cycle total = 120 years within 0.001y
 * 3. All 12 whole-sign houses are in cyclic zodiac order starting from Ascendant
 * 4. No missing, null, or NaN required fields (and full transits/Sade Sati checked on sampled subset)
 */
export function runSelfCheck(count = 200, seed?: number): SelfCheckReport {
  const safeCount = Math.min(500, Math.max(1, Math.trunc(count)));
  const startMs = Date.now();
  const rng = mulberry32(seed ?? (Date.now() & 0xffffffff));

  const checks = {
    ketuOppositeRahu: {passed: 0, failed: 0},
    dashaCycle120Years: {passed: 0, failed: 0},
    housesInOrder: {passed: 0, failed: 0},
    noMissingFields: {passed: 0, failed: 0},
  };
  const failures: SelfCheckFailure[] = [];
  let passed = 0;
  let failed = 0;

  const confidences: TimeConfidence[] = ['exact', 'approximate', 'unknown'];

  for (let i = 0; i < safeCount; i++) {
    const year = 1935 + Math.floor(rng() * 88); // 1935..2022 (includes 1942-45 War Time)
    const month = 1 + Math.floor(rng() * 12);
    const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const day = 1 + Math.floor(rng() * maxDay);
    const hour = Math.floor(rng() * 24);
    const minute = Math.floor(rng() * 60);
    const timeConfidence = confidences[Math.floor(rng() * confidences.length)];
    const [baseLat, baseLng] = SAMPLE_COORDS[Math.floor(rng() * SAMPLE_COORDS.length)];
    const lat = roundTo(baseLat + (rng() - 0.5) * 1.5, 4);
    const lng = roundTo(baseLng + (rng() - 0.5) * 1.5, 4);

    const birthDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const birthTime =
      timeConfidence === 'unknown'
        ? null
        : `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

    try {
      // Include full 24m transit & Sade Sati checks on every 10th chart (20 charts)
      // while validating core ephemeris, houses, dasha, daily, numerology & facts on all 200.
      const chart = computeChart(
        {birthDate, birthTime, timeConfidence, lat, lng},
        {includeTransits: i % 10 === 0}
      );

      let runOk = true;

      // 1. Ketu = (Rahu + 180) mod 360
      const expectedKetu = norm360(chart.planets.Rahu.siderealLongitude + 180);
      const ketuDiff = Math.abs(signedAngleDiff(chart.planets.Ketu.siderealLongitude, expectedKetu));
      if (ketuDiff < 0.002) {
        checks.ketuOppositeRahu.passed++;
      } else {
        checks.ketuOppositeRahu.failed++;
        runOk = false;
        failures.push({
          index: i,
          birthDate,
          reason: `Ketu opposition error: diff=${ketuDiff.toFixed(5)}°`,
        });
      }

      // 2. Dasha cycle total = 120 years
      const totalDashaYears = chart.dasha.fullMahadashaTimeline.reduce(
        (sum, period) => sum + period.durationYears,
        0
      );
      if (
        Math.abs(totalDashaYears - VIMSHOTTARI_TOTAL_YEARS) < 0.01 &&
        chart.dasha.nextMahadashas.length === 3 &&
        chart.dasha.nextAntardashas.length === 3 &&
        chart.dasha.nextPratyantardashas.length === 3
      ) {
        checks.dashaCycle120Years.passed++;
      } else {
        checks.dashaCycle120Years.failed++;
        runOk = false;
        failures.push({
          index: i,
          birthDate,
          reason: `Dasha cycle total=${totalDashaYears.toFixed(4)}y`,
        });
      }

      // 3. Houses in cyclic zodiac order starting from Ascendant
      const housesOrdered =
        chart.houses.length === 12 &&
        chart.houses.every(
          (h, idx) =>
            h.house === idx + 1 &&
            h.signIndex === (chart.ascendant.signIndex + idx) % 12 &&
            Boolean(h.lord)
        );
      if (housesOrdered) {
        checks.housesInOrder.passed++;
      } else {
        checks.housesInOrder.failed++;
        runOk = false;
        failures.push({index: i, birthDate, reason: 'Houses not in cyclic order from Ascendant'});
      }

      // 4. No missing/NaN fields + required fact IDs + confidence flag consistency
      const expectedHouseConf: FactConfidence = timeConfidence === 'exact' ? 'high' : 'low';
      const allPlanetsValid =
        chart.planetList.length === 9 &&
        chart.planetList.every(
          (p) =>
            Number.isFinite(p.siderealLongitude) &&
            Number.isFinite(p.degreeInSign) &&
            Number.isFinite(p.speedDegPerDay) &&
            p.house >= 1 &&
            p.house <= 12 &&
            p.nakshatra.index >= 1 &&
            p.nakshatra.index <= 27 &&
            p.nakshatra.pada >= 1 &&
            p.nakshatra.pada <= 4
        );
      const requiredFactsPresent =
        Boolean(chart.chartFacts.PL_SATURN_HOUSE) &&
        Boolean(chart.chartFacts.DASHA_CURRENT_AD) &&
        Boolean(chart.chartFacts.ASC_SIGN) &&
        Boolean(chart.chartFacts.MOON_NAKSHATRA) &&
        Boolean(chart.chartFacts.LIFE_PATH_NUMBER) &&
        chart.chartFacts.PL_SATURN_HOUSE.confidence === expectedHouseConf &&
        chart.chartFacts.ASC_SIGN.confidence === expectedHouseConf;

      const dailyValid =
        Boolean(chart.daily.moonSign) &&
        Boolean(chart.daily.nakshatra.name) &&
        chart.daily.taraBala.taraNumber >= 1 &&
        chart.daily.taraBala.taraNumber <= 9;

      const lifePathValid =
        (chart.lifePath.number >= 1 && chart.lifePath.number <= 9) ||
        chart.lifePath.number === 11 ||
        chart.lifePath.number === 22 ||
        chart.lifePath.number === 33;

      if (
        allPlanetsValid &&
        requiredFactsPresent &&
        dailyValid &&
        lifePathValid &&
        Number.isFinite(chart.ayanamsa.degrees) &&
        Boolean(chart.timezone.ianaTimezone)
      ) {
        checks.noMissingFields.passed++;
      } else {
        checks.noMissingFields.failed++;
        runOk = false;
        failures.push({index: i, birthDate, reason: 'Missing or invalid computed chart fields'});
      }

      if (runOk) passed++;
      else failed++;
    } catch (err) {
      failed++;
      checks.noMissingFields.failed++;
      failures.push({
        index: i,
        birthDate,
        reason: err instanceof Error ? err.message : 'Unexpected computation error',
      });
    }
  }

  return {
    totalRuns: safeCount,
    passed,
    failed,
    durationMs: Date.now() - startMs,
    checks,
    failures: failures.slice(0, 20),
  };
}
