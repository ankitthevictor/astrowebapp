import * as Astronomy from 'astronomy-engine';
import type {
  AscendantInfo,
  FactConfidence,
  HouseInfo,
  NakshatraInfo,
  PlanetKey,
  PlanetPosition,
} from '../../src/types/chart.ts';
import {computeLahiriAyanamsa} from './ayanamsa.ts';
import {
  NAKSHATRAS,
  PLANET_CODES,
  PLANET_ORDER,
  SIGNS,
  SIGN_LORDS,
  degreeInSignFromLongitude,
  formatDegMin,
  norm360,
  roundTo,
  signIndexFromLongitude,
  signedAngleDiff,
} from './constants.ts';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const SPEED_STEP_HOURS = 1; // ±1 hour central difference for daily speed
const SPEED_STEP_MS = SPEED_STEP_HOURS * 3_600_000;

const PLANET_TO_BODY: Partial<Record<PlanetKey, Astronomy.Body>> = {
  Mars: Astronomy.Body.Mars,
  Mercury: Astronomy.Body.Mercury,
  Jupiter: Astronomy.Body.Jupiter,
  Venus: Astronomy.Body.Venus,
  Saturn: Astronomy.Body.Saturn,
};

/**
 * Compute Mean Lunar Ascending Node (Rahu) tropical ecliptic longitude of date (degrees).
 * Formula: Jean Meeus, "Astronomical Algorithms" (2nd ed., Ch. 47, p. 338).
 * T = Julian centuries TT from J2000.0 (= astroTime.tt / 36525.0).
 */
export function computeMeanRahuTropical(time: Astronomy.AstroTime): number {
  const T = time.tt / 36525.0;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;
  const omega =
    125.0445479 -
    1934.1362891 * T +
    0.0020754 * T2 +
    T3 / 467441.0 -
    T4 / 60616000.0;
  return norm360(omega);
}

/**
 * Compute apparent geocentric tropical ecliptic longitude of date (degrees)
 * using `astronomy-engine`.
 */
export function computeTropicalLongitude(planet: PlanetKey, time: Astronomy.AstroTime): number {
  if (planet === 'Sun') {
    return norm360(Astronomy.SunPosition(time).elon);
  }
  if (planet === 'Moon') {
    return norm360(Astronomy.EclipticGeoMoon(time).lon);
  }
  if (planet === 'Rahu') {
    return computeMeanRahuTropical(time);
  }
  if (planet === 'Ketu') {
    return norm360(computeMeanRahuTropical(time) + 180);
  }

  const body = PLANET_TO_BODY[planet];
  if (!body) {
    throw new Error(`Unsupported planet: ${planet}`);
  }

  // Apparent geocentric equatorial J2000 vector (aberration + light-time included),
  // rotated to true ecliptic of date (ECT) to match SunPosition & EclipticGeoMoon.
  const geoVec = Astronomy.GeoVector(body, time, true);
  const rotEqjToEct = Astronomy.Rotation_EQJ_ECT(time);
  const ectVec = Astronomy.RotateVector(rotEqjToEct, geoVec);
  const sphere = Astronomy.SphereFromVector(ectVec);
  return norm360(sphere.lon);
}

/**
 * Compute True Lahiri sidereal longitude (0..360°) for a planet at a given AstroTime.
 */
export function computeSiderealLongitude(
  planet: PlanetKey,
  time: Astronomy.AstroTime,
  ayanamsaDeg?: number
): {tropical: number; sidereal: number} {
  const ayan = ayanamsaDeg ?? computeLahiriAyanamsa(time).trueDegrees;
  const tropical = computeTropicalLongitude(planet, time);
  const sidereal = norm360(tropical - ayan);
  return {tropical, sidereal};
}

/**
 * Compute Nakshatra (1..27), Pada (1..4), Lord, and elapsed fraction (0..1)
 * from any sidereal longitude.
 */
export function computeNakshatra(siderealLongitude: number): NakshatraInfo {
  const lon = norm360(siderealLongitude);
  const nakSpan = 360 / 27; // 13.333333... degrees (13°20')
  const rawIndex = Math.floor(lon / nakSpan);
  const idx = Math.min(26, Math.max(0, rawIndex));
  const def = NAKSHATRAS[idx];
  const offsetInNak = lon - idx * nakSpan;
  const elapsedFraction = Math.min(1, Math.max(0, offsetInNak / nakSpan));
  const pada = (Math.min(3, Math.floor(elapsedFraction * 4)) + 1) as 1 | 2 | 3 | 4;

  return {
    index: def.index,
    name: def.name,
    lord: def.lord,
    pada,
    elapsedFraction: roundTo(elapsedFraction, 6),
  };
}

/**
 * Compute apparent tropical and True Lahiri sidereal Ascendant (Lagna).
 * Uses true Greenwich Apparent Sidereal Time (`Astronomy.SiderealTime`),
 * true obliquity of the ecliptic (`Astronomy.e_tilt(time).tobl`), and
 * quadrant-safe `atan2(cos(RAMC), -(sin(RAMC)*cos(eps) + tan(lat)*sin(eps)))`.
 */
export function computeAscendant(
  time: Astronomy.AstroTime,
  lat: number,
  lng: number,
  ayanamsaDeg: number,
  confidence: FactConfidence
): AscendantInfo {
  const gastHours = Astronomy.SiderealTime(time);
  const ramcDeg = norm360(gastHours * 15 + lng);
  const ramcRad = ramcDeg * DEG_TO_RAD;

  const epsDeg = Astronomy.e_tilt(time).tobl;
  const epsRad = epsDeg * DEG_TO_RAD;

  // Guard extreme polar latitudes (±89.9°) where tan(lat) diverges
  const clampedLat = Math.max(-89.9, Math.min(89.9, lat));
  const latRad = clampedLat * DEG_TO_RAD;

  const y = Math.cos(ramcRad);
  const x = -(Math.sin(ramcRad) * Math.cos(epsRad) + Math.tan(latRad) * Math.sin(epsRad));
  const tropicalLongitude = norm360(Math.atan2(y, x) * RAD_TO_DEG);
  const siderealLongitude = norm360(tropicalLongitude - ayanamsaDeg);

  const signIndex = signIndexFromLongitude(siderealLongitude);
  const degreeInSign = degreeInSignFromLongitude(siderealLongitude);

  return {
    tropicalLongitude: roundTo(tropicalLongitude, 4),
    siderealLongitude: roundTo(siderealLongitude, 4),
    signIndex,
    sign: SIGNS[signIndex],
    degreeInSign: roundTo(degreeInSign, 4),
    degreeFormatted: formatDegMin(degreeInSign),
    lord: SIGN_LORDS[signIndex],
    confidence,
  };
}

/**
 * Compute all 9 sidereal planets (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn,
 * Mean Rahu, Ketu) with daily speed, retrograde flag, nakshatra/pada, and whole-sign house.
 */
export function computeAllPlanets(
  utcDate: Date,
  ascendantSignIndex: number,
  houseConfidence: FactConfidence,
  ayanamsaDeg: number
): {planets: Record<PlanetKey, PlanetPosition>; planetList: PlanetPosition[]} {
  const time = Astronomy.MakeTime(utcDate);
  const timeBefore = Astronomy.MakeTime(new Date(utcDate.getTime() - SPEED_STEP_MS));
  const timeAfter = Astronomy.MakeTime(new Date(utcDate.getTime() + SPEED_STEP_MS));

  const ayanBefore = computeLahiriAyanamsa(timeBefore).trueDegrees;
  const ayanAfter = computeLahiriAyanamsa(timeAfter).trueDegrees;

  const planets = {} as Record<PlanetKey, PlanetPosition>;
  const planetList: PlanetPosition[] = [];

  for (const key of PLANET_ORDER) {
    let tropical: number;
    let sidereal: number;
    let speedDegPerDay: number;

    if (key === 'Ketu') {
      // Guarantee exact 180° opposition to Rahu in both tropical and sidereal coordinates
      const rahu = planets.Rahu;
      tropical = norm360(rahu.tropicalLongitude + 180);
      sidereal = norm360(rahu.siderealLongitude + 180);
      speedDegPerDay = rahu.speedDegPerDay;
    } else {
      const pos = computeSiderealLongitude(key, time, ayanamsaDeg);
      tropical = pos.tropical;
      sidereal = pos.sidereal;

      const beforeSid = computeSiderealLongitude(key, timeBefore, ayanBefore).sidereal;
      const afterSid = computeSiderealLongitude(key, timeAfter, ayanAfter).sidereal;
      const deltaDeg = signedAngleDiff(afterSid, beforeSid);
      speedDegPerDay = (deltaDeg / (2 * SPEED_STEP_HOURS)) * 24;
    }

    const signIndex = signIndexFromLongitude(sidereal);
    const degreeInSign = degreeInSignFromLongitude(sidereal);
    const house = ((signIndex - ascendantSignIndex + 12) % 12) + 1;

    const position: PlanetPosition = {
      key,
      code: PLANET_CODES[key],
      tropicalLongitude: roundTo(tropical, 4),
      siderealLongitude: roundTo(sidereal, 4),
      signIndex,
      sign: SIGNS[signIndex],
      degreeInSign: roundTo(degreeInSign, 4),
      degreeFormatted: formatDegMin(degreeInSign),
      speedDegPerDay: roundTo(speedDegPerDay, 4),
      retrograde: key === 'Rahu' || key === 'Ketu' ? true : speedDegPerDay < 0,
      house,
      houseConfidence,
      nakshatra: computeNakshatra(sidereal),
    };

    planets[key] = position;
    planetList.push(position);
  }

  return {planets, planetList};
}

/**
 * Construct whole-sign houses (1..12) from Ascendant sign index,
 * assigning each house its sign, traditional lord, and occupying planets.
 */
export function buildWholeSignHouses(
  ascendantSignIndex: number,
  planetList: PlanetPosition[],
  confidence: FactConfidence
): HouseInfo[] {
  const houses: HouseInfo[] = [];

  for (let h = 1; h <= 12; h++) {
    const signIndex = (ascendantSignIndex + h - 1) % 12;
    const occupying = planetList.filter((p) => p.house === h).map((p) => p.key);
    houses.push({
      house: h,
      signIndex,
      sign: SIGNS[signIndex],
      lord: SIGN_LORDS[signIndex],
      planets: occupying,
      confidence,
    });
  }

  return houses;
}
