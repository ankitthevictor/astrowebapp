import * as Astronomy from 'astronomy-engine';
import type {
  FactConfidence,
  PlanetTransitSummary,
  SadeSatiPhase,
  SadeSatiSummary,
  TransitIngress,
} from '../../src/types/chart.ts';
import {
  MS_PER_DAY,
  SIGNS,
  degreeInSignFromLongitude,
  roundTo,
  signIndexFromLongitude,
  signedAngleDiff,
  toIsoDate,
} from './constants.ts';
import {computeSiderealLongitude} from './planets.ts';

type SlowPlanet = 'Jupiter' | 'Saturn' | 'Rahu' | 'Ketu';

const TRANSIT_PLANETS: readonly SlowPlanet[] = ['Jupiter', 'Saturn', 'Rahu', 'Ketu'] as const;
const TRANSIT_WINDOW_DAYS = 731; // 24 months (~2 years)
const BISECTION_TOLERANCE_MS = 120_000; // 2 minutes precision for sign ingress timestamps

function siderealSignAt(planet: SlowPlanet, ms: number): {signIndex: number; lon: number} {
  const time = Astronomy.MakeTime(new Date(ms));
  const {sidereal} = computeSiderealLongitude(planet, time);
  return {signIndex: signIndexFromLongitude(sidereal), lon: sidereal};
}

function refineSignChange(planet: SlowPlanet, msA: number, msB: number, signA: number): number {
  let lo = msA;
  let hi = msB;
  while (hi - lo > BISECTION_TOLERANCE_MS) {
    const mid = Math.floor((lo + hi) / 2);
    const {signIndex} = siderealSignAt(planet, mid);
    if (signIndex === signA) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return hi;
}

function isPlanetRetrogradeAt(planet: SlowPlanet, ms: number): boolean {
  if (planet === 'Rahu' || planet === 'Ketu') return true;
  const before = siderealSignAt(planet, ms - 6 * 3_600_000).lon;
  const after = siderealSignAt(planet, ms + 6 * 3_600_000).lon;
  return signedAngleDiff(after, before) < 0;
}

/**
 * Compute 24-month transits for Jupiter, Saturn, Rahu, and Ketu starting from `asOfUtc`.
 * Finds every sign change (both direct and retrograde re-entries) via daily scan + bisection.
 */
export function computeTransits24Months(
  asOfUtc: Date,
  ascendantSignIndex: number,
  houseConfidence: FactConfidence
): {
  windowStart: string;
  windowEnd: string;
  planets: PlanetTransitSummary[];
} {
  const startMs = asOfUtc.getTime();
  const endMs = startMs + TRANSIT_WINDOW_DAYS * MS_PER_DAY;
  const stepMs = 2 * MS_PER_DAY; // 2-day step is safe for slow outer planets & nodes

  const summaries: PlanetTransitSummary[] = [];

  for (const planet of TRANSIT_PLANETS) {
    const startPos = siderealSignAt(planet, startMs);
    const currentNatalHouse = ((startPos.signIndex - ascendantSignIndex + 12) % 12) + 1;
    const ingresses: TransitIngress[] = [];

    let prevMs = startMs;
    let prevSign = startPos.signIndex;

    for (let cursor = startMs + stepMs; cursor <= endMs + stepMs; cursor += stepMs) {
      const sampleMs = Math.min(cursor, endMs);
      const currPos = siderealSignAt(planet, sampleMs);

      if (currPos.signIndex !== prevSign) {
        const exactMs = refineSignChange(planet, prevMs, sampleMs, prevSign);
        const exactDate = new Date(exactMs);
        const diff = (currPos.signIndex - prevSign + 12) % 12;
        const direction: 'direct' | 'retrograde' = diff === 1 ? 'direct' : 'retrograde';
        const natalHouse = ((currPos.signIndex - ascendantSignIndex + 12) % 12) + 1;

        ingresses.push({
          planet,
          date: toIsoDate(exactDate),
          dateIso: exactDate.toISOString(),
          fromSign: SIGNS[prevSign],
          toSign: SIGNS[currPos.signIndex],
          toSignIndex: currPos.signIndex,
          natalHouse,
          natalHouseConfidence: houseConfidence,
          direction,
        });

        prevSign = currPos.signIndex;
      }

      prevMs = sampleMs;
      if (sampleMs === endMs) break;
    }

    summaries.push({
      planet,
      currentSign: SIGNS[startPos.signIndex],
      currentSignIndex: startPos.signIndex,
      currentDegreeInSign: roundTo(degreeInSignFromLongitude(startPos.lon), 4),
      currentNatalHouse,
      natalHouseConfidence: houseConfidence,
      retrograde: isPlanetRetrogradeAt(planet, startMs),
      ingressesNext24Months: ingresses,
    });
  }

  return {
    windowStart: toIsoDate(new Date(startMs)),
    windowEnd: toIsoDate(new Date(endMs)),
    planets: summaries,
  };
}

/**
 * Compute Sade Sati status and dates (current cycle if active, or next upcoming cycle).
 * Sade Sati occurs when Saturn transits the 12th (rising), 1st (peak), and 2nd (setting)
 * signs from the natal Moon sign (~7.5 years total).
 */
export function computeSadeSati(asOfUtc: Date, natalMoonSignIndex: number): SadeSatiSummary {
  const risingSign = (natalMoonSignIndex + 11) % 12;
  const peakSign = natalMoonSignIndex;
  const settingSign = (natalMoonSignIndex + 1) % 12;
  const sadeSigns = new Set([risingSign, peakSign, settingSign]);

  const asOfMs = asOfUtc.getTime();
  const saturnNow = siderealSignAt('Saturn', asOfMs);
  const houseFromNatalMoon = ((saturnNow.signIndex - natalMoonSignIndex + 12) % 12) + 1;

  let currentPhase: 'rising' | 'peak' | 'setting' | 'none' = 'none';
  if (saturnNow.signIndex === risingSign) currentPhase = 'rising';
  else if (saturnNow.signIndex === peakSign) currentPhase = 'peak';
  else if (saturnNow.signIndex === settingSign) currentPhase = 'setting';

  const active = currentPhase !== 'none';

  // Find an anchor timestamp strictly inside the target Sade Sati cycle
  // (either now if active, or the first entry into risingSign within the next 32 years).
  const stepDays = 10;
  const stepMs = stepDays * MS_PER_DAY;
  let anchorMs: number | null = null;

  if (active) {
    anchorMs = asOfMs;
  } else {
    const maxForwardMs = asOfMs + 32 * 365.25 * MS_PER_DAY;
    for (let t = asOfMs + stepMs; t <= maxForwardMs; t += stepMs) {
      const s = siderealSignAt('Saturn', t).signIndex;
      if (s === risingSign) {
        anchorMs = t;
        break;
      }
    }
  }

  if (anchorMs === null) {
    return {
      active,
      currentPhase,
      natalMoonSign: SIGNS[natalMoonSignIndex],
      saturnCurrentSign: SIGNS[saturnNow.signIndex],
      houseFromNatalMoon,
      cycleStartDate: null,
      cycleEndDate: null,
      phases: [],
    };
  }

  // Scan backward up to 10 years from anchor until Saturn has been strictly outside
  // Sade Sati signs for > 1 year (eliminates retrograde dips across the 11th/12th boundary).
  let scanStartMs = anchorMs;
  const maxBackMs = anchorMs - 10 * 365.25 * MS_PER_DAY;
  let outsideStreakDays = 0;
  for (let t = anchorMs; t >= maxBackMs; t -= stepMs) {
    const s = siderealSignAt('Saturn', t).signIndex;
    if (sadeSigns.has(s)) {
      outsideStreakDays = 0;
    } else {
      outsideStreakDays += stepDays;
      if (outsideStreakDays >= 365) {
        scanStartMs = t;
        break;
      }
    }
    scanStartMs = t;
  }

  // Scan forward up to 10 years from anchor until Saturn has been strictly outside
  // Sade Sati signs for > 1 year.
  let scanEndMs = anchorMs;
  const maxFwdMs = anchorMs + 10 * 365.25 * MS_PER_DAY;
  outsideStreakDays = 0;
  for (let t = anchorMs; t <= maxFwdMs; t += stepMs) {
    const s = siderealSignAt('Saturn', t).signIndex;
    if (sadeSigns.has(s)) {
      outsideStreakDays = 0;
    } else {
      outsideStreakDays += stepDays;
      if (outsideStreakDays >= 365) {
        scanEndMs = t;
        break;
      }
    }
    scanEndMs = t;
  }

  // Record first entry and final exit for each of the 3 Sade Sati signs inside [scanStartMs, scanEndMs]
  const phaseSpecs: {phase: 'rising' | 'peak' | 'setting'; sign: number; houseFromMoon: 12 | 1 | 2}[] = [
    {phase: 'rising', sign: risingSign, houseFromMoon: 12},
    {phase: 'peak', sign: peakSign, houseFromMoon: 1},
    {phase: 'setting', sign: settingSign, houseFromMoon: 2},
  ];

  const firstSeen = new Map<number, number>();
  const lastSeen = new Map<number, number>();

  let prevT = scanStartMs;
  let prevSign = siderealSignAt('Saturn', scanStartMs).signIndex;

  for (let t = scanStartMs + stepMs; t <= scanEndMs; t += stepMs) {
    const currSign = siderealSignAt('Saturn', t).signIndex;

    if (currSign !== prevSign) {
      const exactMs = refineSignChange('Saturn', prevT, t, prevSign);
      if (sadeSigns.has(currSign) && !firstSeen.has(currSign)) {
        firstSeen.set(currSign, exactMs);
      }
      if (sadeSigns.has(prevSign)) {
        lastSeen.set(prevSign, exactMs);
      }
    }

    prevT = t;
    prevSign = currSign;
  }

  const phases: SadeSatiPhase[] = [];
  for (const spec of phaseSpecs) {
    const start = firstSeen.get(spec.sign);
    const end = lastSeen.get(spec.sign);
    if (start !== undefined && end !== undefined) {
      phases.push({
        phase: spec.phase,
        sign: SIGNS[spec.sign],
        houseFromMoon: spec.houseFromMoon,
        startDate: toIsoDate(new Date(start)),
        endDate: toIsoDate(new Date(end)),
      });
    }
  }

  const cycleStartDate = phases.length > 0 ? phases[0].startDate : null;
  const cycleEndDate = phases.length > 0 ? phases[phases.length - 1].endDate : null;

  return {
    active,
    currentPhase,
    natalMoonSign: SIGNS[natalMoonSignIndex],
    saturnCurrentSign: SIGNS[saturnNow.signIndex],
    houseFromNatalMoon,
    cycleStartDate,
    cycleEndDate,
    phases,
  };
}
