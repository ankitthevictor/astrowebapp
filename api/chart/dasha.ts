import type {
  DashaPeriod,
  DashaSummary,
  NakshatraInfo,
  PlanetKey,
} from '../../src/types/chart.ts';
import {
  DASHA_YEAR_DAYS,
  MS_PER_DASHA_YEAR,
  VIMSHOTTARI_ORDER,
  VIMSHOTTARI_TOTAL_YEARS,
  VIMSHOTTARI_YEARS,
  roundTo,
  toIsoDate,
} from './constants.ts';

interface RawSpan {
  level: 'mahadasha' | 'antardasha' | 'pratyantardasha';
  lord: PlanetKey;
  mahaLord: PlanetKey;
  antarLord?: PlanetKey;
  pratyantarLord?: PlanetKey;
  startMs: number;
  endMs: number;
  durationYears: number;
}

function getVimshottariSequence(startLord: PlanetKey): PlanetKey[] {
  const startIdx = VIMSHOTTARI_ORDER.indexOf(startLord);
  const seq: PlanetKey[] = [];
  for (let i = 0; i < VIMSHOTTARI_ORDER.length; i++) {
    seq.push(VIMSHOTTARI_ORDER[(startIdx + i) % VIMSHOTTARI_ORDER.length]);
  }
  return seq;
}

function toDashaPeriod(span: RawSpan, asOfMs: number): DashaPeriod {
  const startDateObj = new Date(span.startMs);
  const endDateObj = new Date(span.endMs);
  return {
    level: span.level,
    lord: span.lord,
    mahaLord: span.mahaLord,
    ...(span.antarLord ? {antarLord: span.antarLord} : {}),
    ...(span.pratyantarLord ? {pratyantarLord: span.pratyantarLord} : {}),
    startDate: toIsoDate(startDateObj),
    endDate: toIsoDate(endDateObj),
    startIso: startDateObj.toISOString(),
    endIso: endDateObj.toISOString(),
    durationYears: roundTo(span.durationYears, 6),
    isCurrent: asOfMs >= span.startMs && asOfMs < span.endMs,
  };
}

function generateAntardashasForMahadasha(
  mahaLord: PlanetKey,
  theoreticalMahaStartMs: number
): RawSpan[] {
  const mahaYears = VIMSHOTTARI_YEARS[mahaLord];
  const seq = getVimshottariSequence(mahaLord);
  const result: RawSpan[] = [];
  let cursorMs = theoreticalMahaStartMs;

  for (const antarLord of seq) {
    const durationYears = (mahaYears * VIMSHOTTARI_YEARS[antarLord]) / VIMSHOTTARI_TOTAL_YEARS;
    const endMs = cursorMs + durationYears * MS_PER_DASHA_YEAR;
    result.push({
      level: 'antardasha',
      lord: antarLord,
      mahaLord,
      antarLord,
      startMs: cursorMs,
      endMs,
      durationYears,
    });
    cursorMs = endMs;
  }

  return result;
}

function generatePratyantardashasForAntardasha(ad: RawSpan): RawSpan[] {
  const antarLord = ad.antarLord ?? ad.lord;
  const seq = getVimshottariSequence(antarLord);
  const result: RawSpan[] = [];
  let cursorMs = ad.startMs;

  for (const pdLord of seq) {
    const durationYears =
      (ad.durationYears * VIMSHOTTARI_YEARS[pdLord]) / VIMSHOTTARI_TOTAL_YEARS;
    const endMs = cursorMs + durationYears * MS_PER_DASHA_YEAR;
    result.push({
      level: 'pratyantardasha',
      lord: pdLord,
      mahaLord: ad.mahaLord,
      antarLord,
      pratyantarLord: pdLord,
      startMs: cursorMs,
      endMs,
      durationYears,
    });
    cursorMs = endMs;
  }

  return result;
}

/**
 * Compute Vimshottari Dasha (Mahadasha, Antardasha, Pratyantardasha)
 * using the standard 120-year cycle and 365.25-day Julian dasha year.
 * Returns the full 120-year Mahadasha timeline plus current and next 3
 * periods at each level for `asOfUtc`.
 */
export function computeVimshottariDasha(
  birthUtc: Date,
  moonNakshatra: NakshatraInfo,
  asOfUtc: Date
): DashaSummary {
  const birthMs = birthUtc.getTime();
  // Clamp query date to >= birth so pre-birth queries still resolve cleanly to birth dasha
  const asOfMs = Math.max(birthMs, asOfUtc.getTime());

  const startLord = moonNakshatra.lord;
  const startLordYears = VIMSHOTTARI_YEARS[startLord];
  const elapsedFraction = Math.min(1, Math.max(0, moonNakshatra.elapsedFraction));
  const remainingFraction = 1 - elapsedFraction;
  const birthBalanceYears = startLordYears * remainingFraction;

  const firstTheoreticalStartMs = birthMs - elapsedFraction * startLordYears * MS_PER_DASHA_YEAR;
  const seq = getVimshottariSequence(startLord);

  // Build full 120-year Mahadasha timeline from birth (birth -> birth + 120y).
  // When elapsedFraction > 0, the 120-year window contains the remaining balance of
  // `startLord`, the next 8 full Mahadashas, and the closing elapsed portion of `startLord`.
  const fullMahaSpans: RawSpan[] = [];
  let cursorMs = birthMs;

  const firstEndMs = cursorMs + birthBalanceYears * MS_PER_DASHA_YEAR;
  fullMahaSpans.push({
    level: 'mahadasha',
    lord: startLord,
    mahaLord: startLord,
    startMs: cursorMs,
    endMs: firstEndMs,
    durationYears: birthBalanceYears,
  });
  cursorMs = firstEndMs;

  for (let i = 1; i < seq.length; i++) {
    const lord = seq[i];
    const yrs = VIMSHOTTARI_YEARS[lord];
    const endMs = cursorMs + yrs * MS_PER_DASHA_YEAR;
    fullMahaSpans.push({
      level: 'mahadasha',
      lord,
      mahaLord: lord,
      startMs: cursorMs,
      endMs,
      durationYears: yrs,
    });
    cursorMs = endMs;
  }

  const closingYears = startLordYears - birthBalanceYears;
  if (closingYears > 1e-9) {
    const closingEndMs = cursorMs + closingYears * MS_PER_DASHA_YEAR;
    fullMahaSpans.push({
      level: 'mahadasha',
      lord: startLord,
      mahaLord: startLord,
      startMs: cursorMs,
      endMs: closingEndMs,
      durationYears: closingYears,
    });
  }

  // Generate extended continuous full Mahadasha cycles (2 cycles = 240 years)
  // so lookups for current + next 3 never run off the end of a cycle.
  interface ExtendedMaha {
    lord: PlanetKey;
    theoreticalStartMs: number;
    clampedStartMs: number;
    endMs: number;
    durationYears: number;
  }

  const extendedMahas: ExtendedMaha[] = [];
  let theoreticalCursor = firstTheoreticalStartMs;
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let i = 0; i < seq.length; i++) {
      const lord = seq[i];
      const fullYears = VIMSHOTTARI_YEARS[lord];
      const startMs = theoreticalCursor;
      const endMs = startMs + fullYears * MS_PER_DASHA_YEAR;
      const clampedStartMs = Math.max(birthMs, startMs);
      extendedMahas.push({
        lord,
        theoreticalStartMs: startMs,
        clampedStartMs,
        endMs,
        durationYears: (endMs - clampedStartMs) / MS_PER_DASHA_YEAR,
      });
      theoreticalCursor = endMs;
    }
  }

  // Locate current Mahadasha index
  let mahaIdx = extendedMahas.findIndex((m) => asOfMs >= m.clampedStartMs && asOfMs < m.endMs);
  if (mahaIdx < 0) mahaIdx = 0;

  const makeMahaPeriod = (m: ExtendedMaha): DashaPeriod =>
    toDashaPeriod(
      {
        level: 'mahadasha',
        lord: m.lord,
        mahaLord: m.lord,
        startMs: m.clampedStartMs,
        endMs: m.endMs,
        durationYears: m.durationYears,
      },
      asOfMs
    );

  const currentMahadasha = makeMahaPeriod(extendedMahas[mahaIdx]);
  const nextMahadashas = extendedMahas.slice(mahaIdx + 1, mahaIdx + 4).map(makeMahaPeriod);

  // Build Antardashas across current MD and next MD (guarantees current + next 3)
  const relevantAds: RawSpan[] = [];
  for (let idx = mahaIdx; idx <= Math.min(extendedMahas.length - 1, mahaIdx + 1); idx++) {
    const m = extendedMahas[idx];
    const rawAds = generateAntardashasForMahadasha(m.lord, m.theoreticalStartMs);
    for (const ad of rawAds) {
      if (ad.endMs > birthMs) {
        relevantAds.push(ad);
      }
    }
  }

  let adIdx = relevantAds.findIndex((ad) => asOfMs >= ad.startMs && asOfMs < ad.endMs);
  if (adIdx < 0) adIdx = 0;

  const clampBirth = (span: RawSpan): RawSpan => {
    if (span.startMs >= birthMs) return span;
    return {
      ...span,
      startMs: birthMs,
      durationYears: (span.endMs - birthMs) / MS_PER_DASHA_YEAR,
    };
  };

  const currentAntardasha = toDashaPeriod(clampBirth(relevantAds[adIdx]), asOfMs);
  const nextAntardashas = relevantAds
    .slice(adIdx + 1, adIdx + 4)
    .map((ad) => toDashaPeriod(clampBirth(ad), asOfMs));

  // Build Pratyantardashas across current AD and next AD (guarantees current + next 3)
  const relevantPds: RawSpan[] = [];
  for (let idx = adIdx; idx <= Math.min(relevantAds.length - 1, adIdx + 1); idx++) {
    const rawPds = generatePratyantardashasForAntardasha(relevantAds[idx]);
    for (const pd of rawPds) {
      if (pd.endMs > birthMs) {
        relevantPds.push(pd);
      }
    }
  }

  let pdIdx = relevantPds.findIndex((pd) => asOfMs >= pd.startMs && asOfMs < pd.endMs);
  if (pdIdx < 0) pdIdx = 0;

  const currentPratyantardasha = toDashaPeriod(clampBirth(relevantPds[pdIdx]), asOfMs);
  const nextPratyantardashas = relevantPds
    .slice(pdIdx + 1, pdIdx + 4)
    .map((pd) => toDashaPeriod(clampBirth(pd), asOfMs));

  return {
    yearLengthDays: DASHA_YEAR_DAYS,
    cycleTotalYears: VIMSHOTTARI_TOTAL_YEARS,
    birthNakshatra: moonNakshatra.name,
    birthBalanceLord: startLord,
    birthBalanceYears: roundTo(birthBalanceYears, 4),
    currentMahadasha,
    nextMahadashas,
    currentAntardasha,
    nextAntardashas,
    currentPratyantardasha,
    nextPratyantardashas,
    fullMahadashaTimeline: fullMahaSpans.map((s) => toDashaPeriod(s, asOfMs)),
  };
}
