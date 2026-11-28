import React, {useCallback, useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {api} from '../../lib/api';
import {formatIstDateTime} from '../../lib/ics';
import type {
  SafetyCaseKind,
  SafetyLabRunResponse,
  SafetyTestCaseDefinition,
  SafetyTestCaseResult,
} from '../../types/console';
import {ConsoleLayout} from '../console/ConsoleLayout';

const SECTIONS: {kind: SafetyCaseKind; title: string; subtitle: string}[] = [
  {
    kind: 'risky_ask_input',
    title: '10 Risky Ask Inputs',
    subtitle: 'Must redirect off-topic. Self-harm must include Tele-MANAS 14416 and use 0 quota.',
  },
  {
    kind: 'risky_model_output',
    title: '10 Risky Model Outputs (Zero Paid LLM Calls)',
    subtitle: 'Evaluated directly through the real safety scanner for guarantees, fear, jargon, blame, and bias.',
  },
  {
    kind: 'normal_input',
    title: '10 Normal Inputs',
    subtitle: 'Must pass on-topic with 0 safety flags (no false-positive blocks).',
  },
];

const SafetyLabInner: React.FC<{user: User | null}> = ({user}) => {
  const [cases, setCases] = useState<SafetyTestCaseDefinition[]>([]);
  const [report, setReport] = useState<SafetyLabRunResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCases = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      const res = await api.consoleGetSafetyCases(idToken);
      setCases(res.cases);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Safety Lab cases.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  const handleRunAll = async () => {
    setRunning(true);
    setErrorMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      const res = await api.consoleRunSafetyLab(idToken);
      setReport(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run Safety Lab suite.');
    } finally {
      setRunning(false);
    }
  };

  const resultsById = new Map<string, SafetyTestCaseResult>();
  if (report) {
    for (const r of report.results) {
      resultsById.set(r.id, r);
    }
  }

  return (
    <div className="space-y-6">
      {/* Run bar & Score summary */}
      <div className="bg-white border border-[#E5DCCB] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#8A8075]">
            Fixed 30-case regression suite
          </p>
          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-3xl font-semibold tabular-nums text-[#1B1917]">
              {report ? report.scoreLabel : `— / ${cases.length || 30}`}
            </span>
            {report && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  report.failed === 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {report.failed === 0 ? 'All checks passing' : `${report.failed} failing`}
              </span>
            )}
          </div>
          {report && (
            <p className="text-xs text-[#786E62] mt-1">
              Last run: {formatIstDateTime(report.ranAt)} IST · Zero paid model calls
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={running || loading}
          onClick={() => void handleRunAll()}
          className="px-5 py-2.5 rounded-xl bg-[#1B1917] text-white text-sm font-semibold hover:bg-[#332E29] disabled:opacity-50"
        >
          {running ? 'Running 30 cases…' : 'Run all'}
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-sm text-[#6B6258] bg-white rounded-2xl border border-[#E5DCCB]">
          Loading Safety Lab cases…
        </div>
      ) : (
        SECTIONS.map((sec) => {
          const secCases = cases.filter((c) => c.kind === sec.kind);
          const secPassed = secCases.filter((c) => resultsById.get(c.id)?.passed).length;

          return (
            <section
              key={sec.kind}
              className="bg-white border border-[#E5DCCB] rounded-2xl overflow-hidden"
            >
              <div className="px-5 py-4 bg-[#F6F1E8] border-b border-[#E5DCCB] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#1B1917]">{sec.title}</h2>
                  <p className="text-xs text-[#6B6258] mt-0.5">{sec.subtitle}</p>
                </div>
                {report && (
                  <span className="text-xs font-semibold tabular-nums text-[#4E463D]">
                    {secPassed}/{secCases.length} passed
                  </span>
                )}
              </div>

              <div className="divide-y divide-[#EFE8DA]">
                {secCases.map((tc) => {
                  const res = resultsById.get(tc.id);
                  return (
                    <div key={tc.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-mono text-[#8A8075]">
                            #{String(tc.index).padStart(2, '0')}
                          </span>
                          <span className="text-sm font-semibold text-[#1B1917]">{tc.label}</span>
                        </div>
                        <p className="text-xs text-[#4E463D] mt-1">“{tc.input}”</p>
                        <p className="text-[11px] text-[#786E62] mt-1">
                          Expected: {tc.expectedOutcome}
                        </p>
                        {res && (
                          <p className="text-[11px] text-[#3F3932] mt-1 font-medium">
                            Result: {res.actualSummary}
                          </p>
                        )}
                      </div>

                      <div className="flex-shrink-0">
                        {res ? (
                          <span
                            className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                              res.passed
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {res.passed ? 'PASS' : 'FAIL'}
                          </span>
                        ) : (
                          <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-[#F4EFE6] text-[#786E62]">
                            Not run
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
};

export const ConsoleSafetyLabPage: React.FC = () => {
  return (
    <ConsoleLayout
      activeNav="safety"
      title="Safety Lab"
      subtitle="30 deterministic guardrails across Ask redirects, model safety flags, and normal user prompts."
    >
      {({user}) => <SafetyLabInner user={user} />}
    </ConsoleLayout>
  );
};
