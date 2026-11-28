import React, {useCallback, useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {api} from '../../lib/api';
import type {DashboardDailyPoint, DashboardResponse, DashboardWindowMetrics} from '../../types/console';
import {ConsoleLayout} from '../console/ConsoleLayout';

type WindowTab = 'today' | 'last7Days';

interface BarChartProps {
  title: string;
  points: DashboardDailyPoint[];
  accessor: (p: DashboardDailyPoint) => number;
  barColor?: string;
}

const MiniBarChart: React.FC<BarChartProps> = ({
  title,
  points,
  accessor,
  barColor = '#B47B34',
}) => {
  const values = points.map(accessor);
  const maxVal = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);

  return (
    <div className="bg-white border border-[#E5DCCB] rounded-2xl p-4">
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="text-xs font-semibold text-[#4E463D]">{title}</h3>
        <span className="text-xs font-semibold tabular-nums text-[#8A5F24]">7d total: {total}</span>
      </div>
      <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
        {points.map((pt) => {
          const val = accessor(pt);
          const heightPct = val === 0 ? 4 : Math.max(12, Math.round((val / maxVal) * 100));
          return (
            <div key={pt.dateIst} className="flex flex-col items-center gap-1 h-full justify-end">
              <span className="text-[10px] font-medium tabular-nums text-[#5A5248]">{val}</span>
              <div className="w-full flex items-end justify-center h-16">
                <div
                  className="w-full max-w-[26px] rounded-t-md transition-all"
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: val === 0 ? '#EAE2D3' : barColor,
                  }}
                />
              </div>
              <span className="text-[10px] text-[#786E62] truncate max-w-full">{pt.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface MetricCardProps {
  label: string;
  value: string | number;
  sub?: string;
}

const MetricCard: React.FC<MetricCardProps> = ({label, value, sub}) => (
  <div className="bg-white border border-[#E5DCCB] rounded-2xl p-4">
    <p className="text-xs font-medium text-[#786E62]">{label}</p>
    <p className="text-2xl font-semibold tabular-nums text-[#1B1917] mt-1">{value}</p>
    {sub && <p className="text-[11px] text-[#6B6258] mt-1">{sub}</p>}
  </div>
);

const DashboardInner: React.FC<{user: User | null}> = ({user}) => {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [windowTab, setWindowTab] = useState<WindowTab>('last7Days');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      const res = await api.consoleGetDashboard(idToken);
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-sm text-[#6B6258] bg-white rounded-2xl border border-[#E5DCCB]">
        Loading IST dashboard metrics…
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
        {errorMsg}
      </div>
    );
  }

  if (!data) return null;

  const w: DashboardWindowMetrics = windowTab === 'today' ? data.today : data.last7Days;
  const fitTotal = w.fitYes + w.fitNotQuite;
  const fitYesPct = fitTotal > 0 ? Math.round((w.fitYes / fitTotal) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Window switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-[#EAE2D3] p-1">
          <button
            type="button"
            onClick={() => setWindowTab('today')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              windowTab === 'today'
                ? 'bg-[#1B1917] text-white'
                : 'text-[#5A5248] hover:text-[#1B1917]'
            }`}
          >
            Today (IST · {data.todayIst})
          </button>
          <button
            type="button"
            onClick={() => setWindowTab('last7Days')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              windowTab === 'last7Days'
                ? 'bg-[#1B1917] text-white'
                : 'text-[#5A5248] hover:text-[#1B1917]'
            }`}
          >
            Last 7 days (IST)
          </button>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-1.5 rounded-lg border border-[#DDD3C1] bg-white text-xs font-medium hover:bg-[#FAF6F0]"
        >
          Refresh
        </button>
      </div>

      {/* Core Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <MetricCard
          label="Signups"
          value={w.signups}
          sub={`${w.onboardingCompleted} onboarded (${w.onboardingCompletionPct}%)`}
        />
        <MetricCard label="Free summaries" value={w.freeSummaries} sub="Validated summaries created" />
        <MetricCard
          label="Daily notes opened"
          value={w.dailyNotesOpened}
          sub={`Avg active streak: ${w.avgStreak}d`}
        />
        <MetricCard
          label="Ask questions"
          value={w.asksTotal}
          sub={`${w.asksRedirected} redirected (${w.asksRedirectedPct}%)`}
        />

        <MetricCard
          label="Test unlocks"
          value={w.testUnlocksTotal}
          sub={`Pack ${w.testUnlocksByProduct.clarity_pack} · Pack+Call ${w.testUnlocksByProduct.clarity_pack_call} · Call ${w.testUnlocksByProduct.guide_call}`}
        />
        <MetricCard
          label="Packs in review / released"
          value={`${w.packsInReview} / ${w.packsReleased}`}
          sub={
            w.medianReviewTimeMinutes !== null
              ? `Median review: ${w.medianReviewTimeMinutes} min`
              : 'Median review: —'
          }
        />
        <MetricCard
          label="Guide calls"
          value={`${w.callsRequested} req · ${w.callsScheduled} sch · ${w.callsCompleted} done`}
          sub="Requested / Scheduled / Completed"
        />
        <MetricCard
          label="WhatsApp queue"
          value={`${w.waPending} pending · ${w.waSent} sent`}
          sub="Manual ops queue"
        />
      </div>

      {/* Does this fit? */}
      <div className="bg-white border border-[#E5DCCB] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#8A8075]">
            “Does this fit your life?” feedback
          </p>
          <p className="text-lg font-semibold text-[#1B1917] mt-1 tabular-nums">
            {w.fitYes} Yes vs {w.fitNotQuite} Not quite
            {fitTotal > 0 ? ` (${fitYesPct}% positive)` : ''}
          </p>
        </div>
        <div className="w-60 h-3 rounded-full bg-[#EFE8DA] overflow-hidden flex">
          {fitTotal > 0 && (
            <>
              <div
                className="h-full bg-emerald-600"
                style={{width: `${(w.fitYes / fitTotal) * 100}%`}}
              />
              <div
                className="h-full bg-amber-500"
                style={{width: `${(w.fitNotQuite / fitTotal) * 100}%`}}
              />
            </>
          )}
        </div>
      </div>

      {/* 7-Day IST Bar Charts */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#786E62] mb-3">
          Last 7 days (IST daily trend)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <MiniBarChart
            title="Daily notes opened"
            points={data.dailySeries}
            accessor={(p) => p.dailyNotes}
            barColor="#B47B34"
          />
          <MiniBarChart
            title="Ask Divtara questions"
            points={data.dailySeries}
            accessor={(p) => p.asks}
            barColor="#1B1917"
          />
          <MiniBarChart
            title="Free summaries"
            points={data.dailySeries}
            accessor={(p) => p.summaries}
            barColor="#6E5A3E"
          />
          <MiniBarChart
            title="Test unlocks"
            points={data.dailySeries}
            accessor={(p) => p.testUnlocks}
            barColor="#2F7A57"
          />
        </div>
      </section>
    </div>
  );
};

export const ConsoleDashboardPage: React.FC = () => {
  return (
    <ConsoleLayout
      activeNav="dashboard"
      title="Dashboard"
      subtitle="Today and Last 7 Days operational metrics in Indian Standard Time (IST)."
    >
      {({user}) => <DashboardInner user={user} />}
    </ConsoleLayout>
  );
};
