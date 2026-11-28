import * as Astronomy from 'astronomy-engine';
import {formatDegMinSec, roundTo} from './constants.ts';

/**
 * True Lahiri (Chitrapaksha) Ayanamsa.
 *
 * Source:
 *   - Indian Astronomical Ephemeris (Positional Astronomy Centre, Kolkata) &
 *     Swiss Ephemeris `SE_SIDM_LAHIRI` definition:
 *       Mean Lahiri ayanamsa at J2000.0 (JD 2451545.0 TT) = 23° 51' 25.5324"
 *       (23.857092333333335°), anchoring Spica (Chitra) at 180°00'00" sidereal.
 *   - General precession in ecliptic longitude: IAU 1976 (Lieske et al., 1977):
 *       p(T) = (5029.0966 * T + 1.11113 * T^2 - 0.000006 * T^3) / 3600 degrees,
 *       where T = (JD_TT - 2451545.0) / 36525.0 = astroTime.tt / 36525.0
 *       (Julian centuries of Terrestrial Time from J2000.0).
 *   - Nutation in longitude Δψ (arcseconds) from `Astronomy.e_tilt(astroTime).dpsi`:
 *       Added so that True Lahiri Ayanamsa and apparent tropical ecliptic longitudes
 *       of date share the same true equinox of date, matching Swiss Ephemeris
 *       true Lahiri sidereal longitudes within ~1 arcsecond.
 *
 * Formula:
 *   meanLahiri(T) = 23.857092333333335 + (5029.0966*T + 1.11113*T^2 - 0.000006*T^3) / 3600
 *   trueLahiri(t) = meanLahiri(T) + dpsi / 3600
 */
export const LAHIRI_J2000_DEG = 23 + 51 / 60 + 25.5324 / 3600; // 23.857092333333335°

export interface AyanamsaCalculation {
  meanDegrees: number;
  trueDegrees: number;
  nutationArcsec: number;
  formatted: string;
}

export function computeLahiriAyanamsa(time: Astronomy.AstroTime): AyanamsaCalculation {
  const T = time.tt / 36525.0;
  const precessionArcsec = 5029.0966 * T + 1.11113 * T * T - 0.000006 * T * T * T;
  const meanDegrees = LAHIRI_J2000_DEG + precessionArcsec / 3600.0;

  const tilt = Astronomy.e_tilt(time);
  const nutationArcsec = tilt.dpsi;
  const trueDegrees = meanDegrees + nutationArcsec / 3600.0;

  return {
    meanDegrees: roundTo(meanDegrees, 6),
    trueDegrees: roundTo(trueDegrees, 6),
    nutationArcsec: roundTo(nutationArcsec, 4),
    formatted: formatDegMinSec(trueDegrees),
  };
}
