import * as Astronomy from 'astronomy-engine';
import type {DailyMoonMetrics, TaraBalaInfo} from '../../src/types/chart.ts';
import {
  SIGNS,
  TARA_BALA_TABLE,
  degreeInSignFromLongitude,
  roundTo,
  signIndexFromLongitude,
  toIsoDate,
} from './constants.ts';
import {computeNakshatra, computeSiderealLongitude} from './planets.ts';

/**
 * Compute Tara Bala (1..9) from birth nakshatra index (1..27) and transit Moon nakshatra index (1..27).
 */
export function computeTaraBala(
  birthNakshatraIndex: number,
  transitNakshatraIndex: number
): TaraBalaInfo {
  const b = birthNakshatraIndex - 1;
  const t = transitNakshatraIndex - 1;
  const count = ((t - b + 27) % 27) + 1; // 1..27
  const taraIdx = (count - 1) % 9; // 0..8
  const def = TARA_BALA_TABLE[taraIdx];

  return {
    count,
    taraNumber: def.taraNumber,
    name: def.name,
    quality: def.quality,
    guidanceTag: def.guidanceTag,
  };
}

/**
 * Compute daily Moon sign, nakshatra, pada, Tara Bala from natal Moon nakshatra,
 * and Chandrashtama flag (transit Moon in 8th sign from natal Moon) for any target UTC date.
 */
export function computeDailyMoonMetrics(
  targetUtc: Date,
  natalMoonSignIndex: number,
  natalMoonNakshatraIndex: number
): DailyMoonMetrics {
  const time = Astronomy.MakeTime(targetUtc);
  const {sidereal} = computeSiderealLongitude('Moon', time);
  const moonSignIndex = signIndexFromLongitude(sidereal);
  const moonDegreeInSign = degreeInSignFromLongitude(sidereal);
  const nakshatra = computeNakshatra(sidereal);
  const taraBala = computeTaraBala(natalMoonNakshatraIndex, nakshatra.index);
  const houseFromNatalMoon = ((moonSignIndex - natalMoonSignIndex + 12) % 12) + 1;
  const chandrashtama = houseFromNatalMoon === 8;

  return {
    date: toIsoDate(targetUtc),
    moonSiderealLongitude: roundTo(sidereal, 4),
    moonSign: SIGNS[moonSignIndex],
    moonSignIndex,
    moonDegreeInSign: roundTo(moonDegreeInSign, 4),
    nakshatra,
    taraBala,
    chandrashtama,
    houseFromNatalMoon,
  };
}
