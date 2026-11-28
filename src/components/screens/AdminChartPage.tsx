import React, {useEffect, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {BRAND_NAME} from '../../../config/brand';
import {api} from '../../lib/api';
import {auth} from '../../lib/firebase';
import type {ChartResult, SelfCheckReport} from '../../types/chart';
import type {TimeConfidence} from '../../types/divtara';

const ADMIN_EMAIL = 'ankit.iitv@gmail.com';

interface Preset {
  label: string;
  birthDate: string;
  birthTime: string;
  timeConfidence: TimeConfidence;
  lat: string;
  lng: string;
}

const PRESETS: Preset[] = [
  {
    label: '14 Mar 1994 · 06:20 · Bengaluru',
    birthDate: '1994-03-14',
    birthTime: '06:20',
    timeConfidence: 'exact',
    lat: '12.9716',
    lng: '77.5946',
  },
  {
    label: '15 Jun 1943 · 12:00 · Mumbai (War Time +06:30)',
    birthDate: '1943-06-15',
    birthTime: '12:00',
    timeConfidence: 'exact',
    lat: '19.0760',
    lng: '72.8777',
  },
  {
    label: '01 Jan 1900 · 12:00 · Chennai (Pre-1906 +05:21)',
    birthDate: '1900-01-01',
    birthTime: '12:00',
    timeConfidence: 'exact',
    lat: '13.0827',
    lng: '80.2707',
  },
];

export const AdminChartPage: React.FC = () => {
  const isDevPreview = import.meta.env.DEV;
  const [authChecked, setAuthChecked] = useState(isDevPreview);
  const [isAuthorized, setIsAuthorized] = useState(isDevPreview);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [birthDate, setBirthDate] = useState('1994-03-14');
  const [birthTime, setBirthTime] = useState('06:20');
  const [timeConfidence, setTimeConfidence] = useState<TimeConfidence>('exact');
  const [lat, setLat] = useState('12.9716');
  const [lng, setLng] = useState('77.5946');
  const [asOfDate, setAsOfDate] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ChartResult | null>(null);

  const [selfCheckLoading, setSelfCheckLoading] = useState(false);
  const [selfCheck, setSelfCheck] = useState<SelfCheckReport | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [factFilter, setFactFilter] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (isDevPreview) {
        setIsAuthorized(true);
        setAuthChecked(true);
        return;
      }
      if (!user) {
        setIsAuthorized(false);
        setAuthChecked(true);
        return;
      }
      try {
        const tokenResult = await user.getIdTokenResult();
        const claims = tokenResult.claims;
        const ok =
          claims.role === 'admin' ||
          claims.admin === true ||
          (user.email === ADMIN_EMAIL && user.emailVerified);
        setIsAuthorized(ok);
      } catch {
        setIsAuthorized(false);
      } finally {
        setAuthChecked(true);
      }
    });
    return unsub;
  }, [isDevPreview]);

  const compute = async (override?: Preset) => {
    setError(null);
    setLoading(true);
    try {
      const idToken = currentUser ? await currentUser.getIdToken() : null;
      const d = override ? override.birthDate : birthDate;
      const t = override ? override.birthTime : birthTime;
      const c = override ? override.timeConfidence : timeConfidence;
      const lt = Number.parseFloat(override ? override.lat : lat);
      const lg = Number.parseFloat(override ? override.lng : lng);

      const res = await api.adminComputeChart(
        {
          birthDate: d,
          birthTime: c === 'unknown' ? null : t,
          timeConfidence: c,
          lat: lt,
          lng: lg,
          ...(asOfDate.trim() ? {asOfDate: asOfDate.trim()} : {}),
        },
        idToken
      );
      setResult(res.chart);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compute chart.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized && !result && !loading) {
      void compute(PRESETS[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthorized]);

  const runSelfCheck = async () => {
    setError(null);
    setSelfCheckLoading(true);
    try {
      const idToken = currentUser ? await currentUser.getIdToken() : null;
      const report = await api.adminRunSelfCheck(200, idToken);
      setSelfCheck(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Self-check failed.');
    } finally {
      setSelfCheckLoading(false);
    }
  };

  const applyPreset = (preset: Preset) => {
    setBirthDate(preset.birthDate);
    setBirthTime(preset.birthTime);
    setTimeConfidence(preset.timeConfidence);
    setLat(preset.lat);
    setLng(preset.lng);
    void compute(preset);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Checking admin access…</p>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">Admin access required</h1>
          <p className="mt-2 text-sm text-slate-600">
            This chart verification workbench is restricted to {BRAND_NAME} admin accounts.
          </p>
          <a
            href="/"
            className="mt-4 inline-block text-sm font-medium text-indigo-700 hover:underline"
          >
            Back to {BRAND_NAME}
          </a>
        </div>
      </div>
    );
  }

  const factsList = result
    ? Object.values(result.chartFacts).filter((f) => {
        if (!factFilter.trim()) return true;
        const q = factFilter.trim().toLowerCase();
        return (
          f.id.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q) ||
          f.label.toLowerCase().includes(q) ||
          String(f.value ?? '').toLowerCase().includes(q)
        );
      })
    : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
              {BRAND_NAME} Internal · Chart Engine Inspector
            </div>
            <h1 className="text-2xl font-semibold text-slate-900 mt-0.5">
              Deterministic Chart Workbench
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              astronomy-engine (MIT) · True Lahiri Ayanamsa · Whole-Sign Houses · Vimshottari (365.25d/yr)
              {isDevPreview ? ' · Development preview access enabled' : ''}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={runSelfCheck}
              disabled={selfCheckLoading}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-medium transition cursor-pointer"
            >
              {selfCheckLoading ? 'Running 200 charts…' : 'Self-check (200 charts)'}
            </button>
            <a
              href="/"
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-sm font-medium"
            >
              Back to app
            </a>
          </div>
        </header>

        {/* Input Form */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Quick presets:</span>
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="text-xs px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-slate-700 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void compute();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <label className="block text-xs font-medium text-slate-700">
              Birth date
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Birth time (local)
              <input
                type="time"
                value={birthTime}
                onChange={(e) => setBirthTime(e.target.value)}
                disabled={timeConfidence === 'unknown'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-400"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Time confidence
              <select
                value={timeConfidence}
                onChange={(e) => setTimeConfidence(e.target.value as TimeConfidence)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
              >
                <option value="exact">exact</option>
                <option value="approximate">approximate</option>
                <option value="unknown">unknown</option>
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Latitude (N+)
              <input
                type="number"
                step="0.0001"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Longitude (E+)
              <input
                type="number"
                step="0.0001"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              As-of date (optional)
              <input
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
              />
            </label>

            <div className="sm:col-span-2 lg:col-span-6 flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
              >
                {loading ? 'Computing…' : 'Compute chart'}
              </button>
              {error && <span className="text-sm text-rose-600">{error}</span>}
            </div>
          </form>
        </section>

        {/* Self-check report */}
        {selfCheck && (
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Self-check report ({selfCheck.totalRuns} random charts)
              </h2>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                  selfCheck.failed === 0
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {selfCheck.passed}/{selfCheck.totalRuns} passed · {selfCheck.durationMs} ms
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Ketu = Rahu + 180°</div>
                <div className="font-semibold mt-0.5">
                  {selfCheck.checks.ketuOppositeRahu.passed} pass /{' '}
                  {selfCheck.checks.ketuOppositeRahu.failed} fail
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Dasha cycle = 120 years</div>
                <div className="font-semibold mt-0.5">
                  {selfCheck.checks.dashaCycle120Years.passed} pass /{' '}
                  {selfCheck.checks.dashaCycle120Years.failed} fail
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Houses in cyclic order</div>
                <div className="font-semibold mt-0.5">
                  {selfCheck.checks.housesInOrder.passed} pass /{' '}
                  {selfCheck.checks.housesInOrder.failed} fail
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">No missing/NaN fields</div>
                <div className="font-semibold mt-0.5">
                  {selfCheck.checks.noMissingFields.passed} pass /{' '}
                  {selfCheck.checks.noMissingFields.failed} fail
                </div>
              </div>
            </div>
            {selfCheck.failures.length > 0 && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3 space-y-1">
                {selfCheck.failures.map((f) => (
                  <div key={`${f.index}-${f.birthDate}`}>
                    #{f.index} ({f.birthDate}): {f.reason}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {result && (
          <>
            {/* Summary cards */}
            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Timezone & UTC</div>
                <div className="font-semibold text-slate-900 mt-1">
                  {result.timezone.ianaTimezone} ({result.timezone.utcOffsetFormatted})
                </div>
                <div className="text-xs text-slate-600 mt-1 font-mono">
                  UTC: {result.timezone.utcDateTimeIso}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Ayanamsa (Lahiri): {result.ayanamsa.formatted} ({result.ayanamsa.degrees.toFixed(4)}°)
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Ascendant (Lagna)</span>
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded font-medium ${
                      result.ascendant.confidence === 'high'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {result.ascendant.confidence} conf
                  </span>
                </div>
                <div className="font-semibold text-slate-900 mt-1">
                  {result.ascendant.sign} {result.ascendant.degreeFormatted}
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  Sidereal: {result.ascendant.siderealLongitude.toFixed(4)}° · Lord:{' '}
                  {result.ascendant.lord}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Moon & Nakshatra</div>
                <div className="font-semibold text-slate-900 mt-1">
                  {result.planets.Moon.sign} {result.planets.Moon.degreeFormatted}
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  {result.moonNakshatra.name} · Pada {result.moonNakshatra.pada} (Lord:{' '}
                  {result.moonNakshatra.lord})
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Life Path Number: <b>{result.lifePath.number}</b>
                  {result.lifePath.isMasterNumber ? ' (Master)' : ''}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Daily Moon ({result.daily.date})</div>
                <div className="font-semibold text-slate-900 mt-1">
                  {result.daily.moonSign} · {result.daily.nakshatra.name} P
                  {result.daily.nakshatra.pada}
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  Tara Bala: {result.daily.taraBala.name} (#{result.daily.taraBala.taraNumber},{' '}
                  {result.daily.taraBala.quality})
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Chandrashtama: <b>{result.daily.chandrashtama ? 'Yes' : 'No'}</b> (House{' '}
                  {result.daily.houseFromNatalMoon} from Moon)
                </div>
              </div>
            </section>

            {/* Planets Table */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900 mb-3">
                Sidereal Planets (Lahiri)
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                      <th className="py-2 pr-3">Planet</th>
                      <th className="py-2 pr-3">Sign</th>
                      <th className="py-2 pr-3">Deg in Sign</th>
                      <th className="py-2 pr-3">Sidereal Lon</th>
                      <th className="py-2 pr-3">Speed (°/d)</th>
                      <th className="py-2 pr-3">Motion</th>
                      <th className="py-2 pr-3">House</th>
                      <th className="py-2 pr-3">Nakshatra / Pada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.planetList.map((p) => (
                      <tr key={p.key}>
                        <td className="py-2 pr-3 font-medium text-slate-900">
                          {p.key} ({p.code})
                        </td>
                        <td className="py-2 pr-3">{p.sign}</td>
                        <td className="py-2 pr-3 font-mono">
                          {p.degreeFormatted} ({p.degreeInSign.toFixed(2)}°)
                        </td>
                        <td className="py-2 pr-3 font-mono">{p.siderealLongitude.toFixed(4)}°</td>
                        <td className="py-2 pr-3 font-mono">{p.speedDegPerDay.toFixed(4)}</td>
                        <td className="py-2 pr-3">
                          {p.retrograde ? (
                            <span className="text-xs font-medium text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded">
                              Retrograde
                            </span>
                          ) : (
                            <span className="text-xs text-slate-600">Direct</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          H{p.house}{' '}
                          {p.houseConfidence === 'low' && (
                            <span className="text-[11px] text-amber-700">(low conf)</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          {p.nakshatra.name} · P{p.nakshatra.pada} ({p.nakshatra.lord})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Houses & Vimshottari Dasha */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-semibold text-slate-900">Whole-Sign Houses</h2>
                  <span className="text-xs text-slate-500">
                    Confidence: {result.ascendant.confidence}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                        <th className="py-1.5 pr-3">House</th>
                        <th className="py-1.5 pr-3">Sign</th>
                        <th className="py-1.5 pr-3">Lord</th>
                        <th className="py-1.5">Planets</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.houses.map((h) => (
                        <tr key={h.house}>
                          <td className="py-1.5 pr-3 font-medium">House {h.house}</td>
                          <td className="py-1.5 pr-3">{h.sign}</td>
                          <td className="py-1.5 pr-3">{h.lord}</td>
                          <td className="py-1.5 text-slate-600">
                            {h.planets.length > 0 ? h.planets.join(', ') : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Vimshottari Dasha (as of {result.asOfDate})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    365.25d/yr · Birth balance: {result.dasha.birthBalanceLord} (
                    {result.dasha.birthBalanceYears.toFixed(2)}y)
                  </p>
                </div>

                {[
                  {
                    title: 'Mahadasha (current + next 3)',
                    items: [result.dasha.currentMahadasha, ...result.dasha.nextMahadashas],
                  },
                  {
                    title: 'Antardasha (current + next 3)',
                    items: [result.dasha.currentAntardasha, ...result.dasha.nextAntardashas],
                  },
                  {
                    title: 'Pratyantardasha (current + next 3)',
                    items: [
                      result.dasha.currentPratyantardasha,
                      ...result.dasha.nextPratyantardashas,
                    ],
                  },
                ].map((group) => (
                  <div key={group.title}>
                    <div className="text-xs font-semibold text-slate-600 uppercase mb-1">
                      {group.title}
                    </div>
                    <table className="w-full text-xs text-left border-collapse">
                      <tbody className="divide-y divide-slate-100">
                        {group.items.map((p, idx) => (
                          <tr
                            key={`${group.title}-${idx}`}
                            className={idx === 0 ? 'bg-indigo-50/70 font-medium' : ''}
                          >
                            <td className="py-1.5 px-2">
                              {p.level === 'mahadasha'
                                ? p.mahaLord
                                : p.level === 'antardasha'
                                  ? `${p.mahaLord} / ${p.lord}`
                                  : `${p.mahaLord} / ${p.antarLord} / ${p.lord}`}
                              {idx === 0 ? ' (current)' : ''}
                            </td>
                            <td className="py-1.5 px-2 font-mono">
                              {p.startDate} → {p.endDate}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </section>
            </div>

            {/* Transits & Sade Sati */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Slow-Planet Transits ({result.transits.windowStart} → {result.transits.windowEnd})
                </h2>
                <div className="text-xs text-slate-600">
                  Sade Sati:{' '}
                  <b className={result.transits.sadeSati.active ? 'text-amber-700' : 'text-slate-800'}>
                    {result.transits.sadeSati.active
                      ? `Active (${result.transits.sadeSati.currentPhase})`
                      : 'Not currently active'}
                  </b>
                  {result.transits.sadeSati.cycleStartDate && result.transits.sadeSati.cycleEndDate
                    ? ` · Cycle: ${result.transits.sadeSati.cycleStartDate} → ${result.transits.sadeSati.cycleEndDate}`
                    : ''}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.transits.planets.map((tr) => (
                  <div key={tr.planet} className="border border-slate-200 rounded-lg p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{tr.planet}</span>
                      <span className="text-xs text-slate-600">
                        Now: {tr.currentSign} ({tr.currentDegreeInSign.toFixed(1)}°) · House{' '}
                        {tr.currentNatalHouse}
                        {tr.retrograde ? ' (R)' : ''}
                      </span>
                    </div>
                    {tr.ingressesNext24Months.length === 0 ? (
                      <p className="text-xs text-slate-500 mt-2">
                        No sign changes within the next 24 months.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1 text-xs text-slate-700">
                        {tr.ingressesNext24Months.map((ing, i) => (
                          <li key={`${tr.planet}-${i}`} className="font-mono">
                            {ing.date}: {ing.fromSign} → <b>{ing.toSign}</b> (House{' '}
                            {ing.natalHouse}, {ing.direction})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              {result.transits.sadeSati.phases.length > 0 && (
                <div className="border border-slate-200 rounded-lg p-3">
                  <div className="text-xs font-semibold uppercase text-slate-600 mb-2">
                    Sade Sati Phases (Natal Moon: {result.transits.sadeSati.natalMoonSign})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    {result.transits.sadeSati.phases.map((ph) => (
                      <div key={ph.phase} className="bg-slate-50 rounded p-2">
                        <div className="font-semibold capitalize">
                          {ph.phase} ({ph.sign}, H{ph.houseFromMoon} from Moon)
                        </div>
                        <div className="font-mono text-slate-600 mt-0.5">
                          {ph.startDate} → {ph.endDate}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* chartFacts table */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    chartFacts ({Object.keys(result.chartFacts).length} facts)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Stable IDs cached in Firestore charts/&#123;uid&#125; for downstream citation
                    validation.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Filter fact ID or label…"
                    value={factFilter}
                    onChange={(e) => setFactFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRawJson((v) => !v)}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
                  >
                    {showRawJson ? 'Hide JSON' : 'Show JSON'}
                  </button>
                </div>
              </div>

              {showRawJson ? (
                <pre className="text-xs bg-slate-900 text-slate-100 p-4 rounded-lg overflow-auto max-h-96">
                  {JSON.stringify(result.chartFacts, null, 2)}
                </pre>
              ) : (
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="sticky top-0 bg-white">
                      <tr className="border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2 pr-3">Fact ID</th>
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">Label</th>
                        <th className="py-2 pr-3">Value</th>
                        <th className="py-2 pr-3">House-based</th>
                        <th className="py-2">Confidence</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {factsList.map((f) => (
                        <tr key={f.id}>
                          <td className="py-1.5 pr-3 font-mono font-medium text-indigo-800">
                            {f.id}
                          </td>
                          <td className="py-1.5 pr-3 text-slate-500">{f.category}</td>
                          <td className="py-1.5 pr-3">{f.label}</td>
                          <td className="py-1.5 pr-3 font-mono">
                            {String(f.value ?? '—')}
                            {f.unit ? ` ${f.unit}` : ''}
                          </td>
                          <td className="py-1.5 pr-3">{f.houseBased ? 'Yes' : 'No'}</td>
                          <td className="py-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded font-medium ${
                                f.confidence === 'high'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {f.confidence}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
