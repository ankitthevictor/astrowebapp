import * as Astronomy from 'astronomy-engine';
import {describe, expect, it} from 'vitest';
import {computeLahiriAyanamsa} from '../api/chart/ayanamsa';
import {norm360, signedAngleDiff} from '../api/chart/constants';
import {computeDailyMoonMetrics, computeTaraBala} from '../api/chart/daily';
import {computeChart, runSelfCheck} from '../api/chart/engine';
import {computeLifePathNumber} from '../api/chart/numerology';
import {lookupIanaTimezone, resolveTimezoneAndUtc} from '../api/chart/timezone';

describe('Chart Engine: Timezone & Historical Offsets', () => {
  it('resolves IANA timezone from lat/lng without hardcoding +05:30', () => {
    expect(lookupIanaTimezone(12.9716, 77.5946)).toBe('Asia/Kolkata');
    expect(lookupIanaTimezone(51.5074, -0.1278)).toBe('Europe/London');
    expect(lookupIanaTimezone(40.7128, -74.006)).toBe('America/New_York');
  });

  it('handles India 1942-45 War Time (+06:30) and pre-1906 local mean time (+05:21)', () => {
    const warTime = resolveTimezoneAndUtc('1943-06-15', '12:00', 'exact', 19.076, 72.8777);
    expect(warTime.resolution.ianaTimezone).toBe('Asia/Kolkata');
    expect(warTime.resolution.utcOffsetFormatted).toBe('+06:30');
    expect(warTime.utcDate.toISOString()).toBe('1943-06-15T05:30:00.000Z');

    const preIst = resolveTimezoneAndUtc('1900-01-01', '12:00', 'exact', 13.0827, 80.2707);
    expect(preIst.resolution.ianaTimezone).toBe('Asia/Kolkata');
    expect(preIst.resolution.utcOffsetMinutes).toBeCloseTo(321.1667, 2); // +05:21:10 Madras Mean Time
    expect(preIst.resolution.utcOffsetFormatted).toBe('+05:21');
  });

  it('defaults unknown birth time to local noon and marks usedDefaultNoon', () => {
    const res = resolveTimezoneAndUtc('1994-03-14', null, 'unknown', 12.9716, 77.5946);
    expect(res.resolution.usedDefaultNoon).toBe(true);
    expect(res.utcDate.toISOString()).toBe('1994-03-14T06:30:00.000Z');
  });
});

describe('Chart Engine: Lahiri Ayanamsa & Reference Chart (14 Mar 1994, 06:20 IST, Bengaluru)', () => {
  const chart = computeChart({
    birthDate: '1994-03-14',
    birthTime: '06:20',
    timeConfidence: 'exact',
    lat: 12.9716,
    lng: 77.5946,
    asOfDate: '2026-04-15',
  });

  it('computes True Lahiri ayanamsa accurately at J2000 and 1994', () => {
    const j2000 = computeLahiriAyanamsa(Astronomy.MakeTime(new Date('2000-01-01T12:00:00Z')));
    expect(j2000.meanDegrees).toBeCloseTo(23.857092, 4);

    // 14 Mar 1994 True Lahiri should be ~23.78° (23°46'49")
    expect(chart.ayanamsa.degrees).toBeGreaterThan(23.75);
    expect(chart.ayanamsa.degrees).toBeLessThan(23.81);
  });

  it('computes accurate Ascendant, Moon, Nakshatra, and all 9 sidereal planets', () => {
    expect(chart.timezone.ianaTimezone).toBe('Asia/Kolkata');
    expect(chart.timezone.utcOffsetFormatted).toBe('+05:30');
    expect(chart.timezone.utcDateTimeIso).toBe('1994-03-14T00:50:00.000Z');

    // Sunrise birth in mid-March -> Aquarius rising (~25°58'), Sun in late Aquarius (~29°26')
    expect(chart.ascendant.sign).toBe('Aquarius');
    expect(chart.ascendant.degreeInSign).toBeGreaterThan(25);
    expect(chart.ascendant.degreeInSign).toBeLessThan(27);
    expect(chart.ascendant.lord).toBe('Saturn');

    expect(chart.planets.Sun.sign).toBe('Aquarius');
    expect(chart.planets.Sun.house).toBe(1);
    expect(chart.planets.Saturn.sign).toBe('Aquarius');
    expect(chart.planets.Saturn.house).toBe(1);

    // Moon in Pisces (~18°38'), Revati Pada 1 (Mercury lord)
    expect(chart.planets.Moon.sign).toBe('Pisces');
    expect(chart.planets.Moon.house).toBe(2);
    expect(chart.moonNakshatra.name).toBe('Revati');
    expect(chart.moonNakshatra.pada).toBe(1);
    expect(chart.moonNakshatra.lord).toBe('Mercury');

    // Ketu is strictly Rahu + 180°
    const expectedKetu = norm360(chart.planets.Rahu.siderealLongitude + 180);
    expect(Math.abs(signedAngleDiff(chart.planets.Ketu.siderealLongitude, expectedKetu))).toBeLessThan(
      0.001
    );
    expect(chart.planets.Rahu.retrograde).toBe(true);
    expect(chart.planets.Ketu.retrograde).toBe(true);

    // Whole-sign houses in exact cyclic order from Aquarius
    expect(chart.houses).toHaveLength(12);
    expect(chart.houses[0].sign).toBe('Aquarius');
    expect(chart.houses[0].lord).toBe('Saturn');
    expect(chart.houses[1].sign).toBe('Pisces');
    expect(chart.houses[1].lord).toBe('Jupiter');
    expect(chart.houses[11].sign).toBe('Capricorn');
  });

  it('computes Vimshottari Dasha totaling 120 years with current + next 3 MD/AD/PD', () => {
    const totalYears = chart.dasha.fullMahadashaTimeline.reduce(
      (sum, p) => sum + p.durationYears,
      0
    );
    expect(totalYears).toBeCloseTo(120, 4);
    expect(chart.dasha.yearLengthDays).toBe(365.25);
    expect(chart.dasha.birthBalanceLord).toBe('Mercury');
    expect(chart.dasha.nextMahadashas).toHaveLength(3);
    expect(chart.dasha.nextAntardashas).toHaveLength(3);
    expect(chart.dasha.nextPratyantardashas).toHaveLength(3);
    expect(chart.dasha.currentMahadasha.isCurrent).toBe(true);
    expect(chart.dasha.currentAntardasha.isCurrent).toBe(true);
    expect(chart.dasha.currentPratyantardasha.isCurrent).toBe(true);
  });

  it('computes 24-month transits for Jupiter, Saturn, Rahu, Ketu and Sade Sati status', () => {
    expect(chart.transits.planets.map((p) => p.planet)).toEqual([
      'Jupiter',
      'Saturn',
      'Rahu',
      'Ketu',
    ]);
    // In April 2026, Saturn transits Pisces, which is the 1st sign from Pisces natal Moon -> Peak Sade Sati!
    expect(chart.transits.sadeSati.natalMoonSign).toBe('Pisces');
    expect(chart.transits.sadeSati.active).toBe(true);
    expect(chart.transits.sadeSati.currentPhase).toBe('peak');
    expect(chart.transits.sadeSati.phases).toHaveLength(3);
    expect(chart.transits.sadeSati.cycleStartDate).toBeTruthy();
    expect(chart.transits.sadeSati.cycleEndDate).toBeTruthy();
  });

  it('produces stable chartFacts IDs and high confidence when time is exact', () => {
    expect(chart.chartFacts.PL_SATURN_HOUSE.value).toBe(1);
    expect(chart.chartFacts.PL_SATURN_HOUSE.confidence).toBe('high');
    expect(chart.chartFacts.PL_SATURN_HOUSE.houseBased).toBe(true);
    expect(chart.chartFacts.DASHA_CURRENT_AD.value).toContain('-');
    expect(chart.chartFacts.LIFE_PATH_NUMBER.value).toBe(4); // 1+9+9+4+0+3+1+4 = 31 -> 4
  });
});

describe('Chart Engine: Confidence Flagging, Daily Moon, Numerology, and 200-Chart Self-Check', () => {
  it('flags all house-based facts as low confidence when timeConfidence is approximate or unknown', () => {
    for (const conf of ['approximate', 'unknown'] as const) {
      const c = computeChart(
        {
          birthDate: '1994-03-14',
          birthTime: conf === 'unknown' ? null : '06:20',
          timeConfidence: conf,
          lat: 12.9716,
          lng: 77.5946,
          asOfDate: '2026-04-15',
        },
        {includeTransits: false}
      );

      expect(c.ascendant.confidence).toBe('low');
      expect(c.chartFacts.ASC_SIGN.confidence).toBe('low');
      expect(c.chartFacts.PL_SATURN_HOUSE.confidence).toBe('low');
      expect(c.chartFacts.HOUSE_1_LORD.confidence).toBe('low');
      // Non-house facts remain high confidence
      expect(c.chartFacts.PL_SATURN_SIGN.confidence).toBe('high');
      expect(c.chartFacts.LIFE_PATH_NUMBER.confidence).toBe('high');
    }
  });

  it('computes Tara Bala and Chandrashtama accurately', () => {
    expect(computeTaraBala(1, 1).name).toBe('Janma');
    expect(computeTaraBala(1, 2).name).toBe('Sampat');
    expect(computeTaraBala(1, 9).name).toBe('Parama Mitra');
    expect(computeTaraBala(27, 1).name).toBe('Sampat'); // wrap-around count = 2

    const daily = computeDailyMoonMetrics(new Date('2026-04-15T12:00:00Z'), 11, 27);
    expect(daily.moonSign).toBeTruthy();
    expect(daily.nakshatra.index).toBeGreaterThanOrEqual(1);
    expect(daily.nakshatra.index).toBeLessThanOrEqual(27);
    expect(daily.chandrashtama).toBe(daily.houseFromNatalMoon === 8);
  });

  it('computes Life Path Number including Master Numbers 11, 22, 33', () => {
    // 1994-03-14: 1+9+9+4+0+3+1+4 = 31 -> 3+1 = 4
    expect(computeLifePathNumber('1994-03-14').number).toBe(4);
    // 1992-05-03: 1+9+9+2+0+5+0+3 = 29 -> 11 (Master Number)
    const lp11 = computeLifePathNumber('1992-05-03');
    expect(lp11.number).toBe(11);
    expect(lp11.isMasterNumber).toBe(true);
    // 1984-07-04: 1+9+8+4+0+7+0+4 = 33 (Master Number)
    const lp33 = computeLifePathNumber('1984-07-04');
    expect(lp33.number).toBe(33);
    expect(lp33.isMasterNumber).toBe(true);
  });

  it('passes 200-chart randomized self-check with zero failures', () => {
    const report = runSelfCheck(200, 20260415);
    expect(report.totalRuns).toBe(200);
    expect(report.passed).toBe(200);
    expect(report.failed).toBe(0);
    expect(report.checks.ketuOppositeRahu.passed).toBe(200);
    expect(report.checks.dashaCycle120Years.passed).toBe(200);
    expect(report.checks.housesInOrder.passed).toBe(200);
    expect(report.checks.noMissingFields.passed).toBe(200);
  });
});
