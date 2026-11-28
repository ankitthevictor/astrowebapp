import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {PlanApiResponse} from '../../types/divtara';
import {FitCard} from '../FitCard';
import {Icon} from '../SvgSprites';

const PLAN_INCLUDES = [
  'What is happening — real-life facts first',
  '3 clear options with honest trade-offs',
  'A 7-day plan with 5 small, tickable steps',
  'What to avoid + a 7-day check-in date',
  'Reviewed by a human guide before release',
];

const PACK_PREP_STEPS = [
  'Reading your cached birth details',
  'Matching timing notes to your situation',
  'Drafting your 3 options and 7-day steps',
  'Running safety checks for human review',
];

function formatCheckInDate(isoDate: string | null): string {
  if (!isoDate) return '7 days after release';
  const dt = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export const PlanTab: React.FC = () => {
  const {
    state,
    setTab,
    openOverlay,
    openPay,
    refreshUserPack,
    generateUserClarityPack,
    toggleClarityPackStep,
    showToast,
  } = useAppStore();

  const [data, setData] = useState<PlanApiResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [prepStepIdx, setPrepStepIdx] = useState(0);

  const sitCtx = state.ctx[state.sit];
  const ctxKey = sitCtx.join(',');

  useEffect(() => {
    let active = true;
    api
      .getPlan({situation: state.sit, ctx: sitCtx, seed: state.uid || 'guest'})
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit, ctxKey, state.uid]);

  // Animate preparing steps smoothly while the Clarity Pack generates
  useEffect(() => {
    if (!state.packGenerating) {
      setPrepStepIdx(0);
      return;
    }
    const id = window.setInterval(() => {
      setPrepStepIdx((prev) => (prev < PACK_PREP_STEPS.length - 1 ? prev + 1 : prev));
    }, 900);
    return () => window.clearInterval(id);
  }, [state.packGenerating]);

  // Refresh pack status when returning to the Plan tab while waiting for guide review
  useEffect(() => {
    if (state.paid && state.pack && state.pack.status !== 'released' && !state.packGenerating) {
      void refreshUserPack();
    }
  }, [state.paid, state.pack?.id, state.pack?.status, state.packGenerating, refreshUserPack]);

  const handleCheckStatus = async () => {
    setRefreshing(true);
    const updated = await refreshUserPack();
    setRefreshing(false);
    if (updated?.status === 'released') {
      showToast('Your guide has released your Clarity Pack.');
    } else {
      showToast('Your guide is still reviewing your plan.');
    }
  };

  const pack = state.pack;
  const released = pack?.status === 'released';
  const doneCount = pack ? pack.stepCompletions.filter(Boolean).length : 0;

  return (
    <>
      <div className="pgt">
        <h1>My Plan</h1>
        <p>
          {pack?.situationLabel ?? data?.situationLabel ?? 'Career'}
          {state.paid ? ' · Clarity Pack' : ''}
        </p>
      </div>

      <div className="sec">
        {/* 1) Preparing screen while Clarity Pack pipeline runs */}
        {state.packGenerating && (
          <div className="card" style={{padding: '24px 18px', textAlign: 'center'}}>
            <div className="spin" style={{margin: '0 auto 14px'}} />
            <div className="big">Preparing your Clarity Pack</div>
            <p className="cs" style={{marginTop: '6px'}}>
              Putting your real-life context, timing notes, and 7-day steps together for your guide.
            </p>
            <div style={{display: 'grid', gap: '10px', marginTop: '18px', textAlign: 'left'}}>
              {PACK_PREP_STEPS.map((label, idx) => {
                const done = idx < prepStepIdx;
                const current = idx === prepStepIdx;
                return (
                  <div
                    key={label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      fontSize: '13.5px',
                      color: done || current ? 'var(--ink)' : 'var(--mut)',
                      fontWeight: current ? 600 : 400,
                    }}
                  >
                    <span
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        background: done
                          ? 'var(--green-soft)'
                          : current
                            ? 'var(--gold-soft)'
                            : 'var(--soft)',
                        color: done
                          ? 'var(--green)'
                          : current
                            ? 'var(--gold-ink)'
                            : 'var(--mut)',
                        fontSize: '12px',
                        flexShrink: 0,
                      }}
                    >
                      {done ? '✓' : idx + 1}
                    </span>
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 2) Generation error recovery (user already has entitlement) */}
        {!state.packGenerating && state.paid && !pack && (
          <div className="card">
            <div className="ct">Your Clarity Pack is unlocked</div>
            <p className="cs" style={{marginTop: '6px'}}>
              {state.packError ||
                'Tap below to generate your Clarity Pack and send it to your guide for review.'}
            </p>
            <button
              type="button"
              className="btn gold"
              style={{marginTop: '14px'}}
              onClick={() => void generateUserClarityPack()}
            >
              Prepare my Clarity Pack
            </button>
          </div>
        )}

        {/* 3) Waiting for human guide review (status === 'in_review' | 'changes_requested') */}
        {!state.packGenerating && pack && !released && (
          <>
            <div className="card" style={{padding: '22px 18px'}}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '5px 12px',
                  borderRadius: '999px',
                  background: 'var(--gold-soft)',
                  color: 'var(--gold-ink)',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                Human review in progress
              </div>
              <div className="big" style={{marginTop: '12px'}}>
                Your guide is reviewing your plan
              </div>
              <p className="cs" style={{marginTop: '8px', lineHeight: 1.55}}>
                Every Clarity Pack is read and checked by a real guide before it is released to you.
                We make sure your real-life facts come first and your 7-day steps feel calm and doable.
              </p>

              <div
                style={{
                  marginTop: '16px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'var(--soft)',
                  fontSize: '13px',
                  color: 'var(--ink)',
                  display: 'grid',
                  gap: '6px',
                }}
              >
                <div>
                  <b>Focus:</b> {pack.situationLabel}
                  {pack.userStatus ? ` · ${pack.userStatus}` : ''}
                </div>
                <div>
                  <b>Product:</b>{' '}
                  {pack.product === 'clarity_pack_call'
                    ? 'Clarity Pack + Guide call'
                    : 'Clarity Pack'}
                </div>
                <div>
                  <b>Check-in:</b> Scheduled 7 days after your guide releases your plan
                </div>
              </div>

              <button
                type="button"
                className="btn"
                style={{marginTop: '16px'}}
                disabled={refreshing}
                onClick={handleCheckStatus}
              >
                {refreshing ? 'Checking status…' : 'Check review status'}
              </button>

              {import.meta.env.DEV && (
                <a
                  href="/console/review"
                  className="lnk"
                  style={{
                    display: 'block',
                    textAlign: 'center',
                    marginTop: '12px',
                    fontSize: '12.5px',
                  }}
                >
                  Open Guide Review Console (/console/review) →
                </a>
              )}
            </div>

            {data && (
              <div className="card">
                <div className="lbl2">While you wait · your summary</div>
                <div className="ct" style={{marginTop: '6px'}}>
                  {state.summary?.headline ?? data.headline}
                </div>
                <div className="chips" style={{marginTop: '10px'}}>
                  {pack.contextChips.map((chip) => (
                    <span className="chip" key={chip}>
                      {chip}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* 4) Released Clarity Pack (status === 'released') */}
        {!state.packGenerating && pack && released && (
          <>
            <div className="card">
              <div className="lbl2">1 · What is happening</div>
              <div className="big" style={{marginTop: '6px'}}>
                {pack.plan.headline}
              </div>
              <ul
                style={{
                  margin: '12px 0 0 18px',
                  fontSize: '14px',
                  color: 'var(--ink)',
                  lineHeight: 1.6,
                  display: 'grid',
                  gap: '8px',
                }}
              >
                {pack.plan.whatIsHappening.map((line, i) => (
                  <li key={`happening-${i}`}>{line}</li>
                ))}
              </ul>
              <div className="chips" style={{marginTop: '12px'}}>
                {pack.contextChips.map((chip) => (
                  <span className="chip" key={chip}>
                    {chip}
                  </span>
                ))}
              </div>
            </div>

            <FitCard checkLine={state.summary?.fitLine ?? data?.checkLine ?? ''} />

            <div className="card">
              <div className="lbl2">2 · A reflection to sit with</div>
              <div
                className="vp"
                style={{padding: '10px 0 2px', gridTemplateColumns: '38px 1fr'}}
              >
                <span
                  className="ib"
                  style={{width: '36px', height: '36px', borderRadius: '11px'}}
                >
                  <Icon name="doc" />
                </span>
                <div>
                  <b style={{fontSize: '15px'}}>{pack.tarotCard.card}</b>
                  <span style={{marginTop: '2px'}}>{pack.tarotCard.reflection}</span>
                </div>
              </div>
              <p className="cs" style={{fontSize: '12px', marginTop: '6px'}}>
                A question for clarity, not a prediction.
              </p>
            </div>

            <div className="card">
              <div className="lbl2">3 · Three options with trade-offs</div>
              <div style={{display: 'grid', gap: '12px', marginTop: '10px'}}>
                {pack.plan.options.map((opt, idx) => (
                  <div
                    key={`opt-${idx}`}
                    style={{
                      padding: '14px',
                      borderRadius: '14px',
                      background: 'var(--soft)',
                      display: 'grid',
                      gap: '6px',
                    }}
                  >
                    <b style={{fontSize: '15px', color: 'var(--ink)'}}>
                      Option {idx + 1}: {opt.title}
                    </b>
                    <p style={{margin: 0, fontSize: '13.5px', color: 'var(--ink)', lineHeight: 1.5}}>
                      {opt.summary}
                    </p>
                    <div style={{fontSize: '12.5px', color: 'var(--green)', lineHeight: 1.45}}>
                      <b>Upside:</b> {opt.upside}
                    </div>
                    <div style={{fontSize: '12.5px', color: 'var(--mut)', lineHeight: 1.45}}>
                      <b>Trade-off:</b> {opt.tradeOff}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="lbl2">4 · Your 7-day plan · {doneCount} of 5</div>
              <div className="prog" style={{margin: '8px 0 6px'}}>
                <i style={{width: `${(doneCount / 5) * 100}%`}} />
              </div>
              <div style={{marginTop: '4px'}}>
                {pack.plan.sevenDayPlan.map((step, idx) => {
                  const isDone = Boolean(pack.stepCompletions[idx]);
                  return (
                    <button
                      key={step.id || `step-${idx}`}
                      type="button"
                      className="step"
                      aria-pressed={isDone}
                      onClick={() => void toggleClarityPackStep(idx)}
                    >
                      <span className="cb">
                        <Icon name="check" />
                      </span>
                      <span>
                        <em>{step.dayLabel}</em>
                        <b>{step.text}</b>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="cs" style={{fontSize: '12px'}}>
                Your progress saves automatically as you tick each step.
              </p>
            </div>

            <div className="card">
              <div className="lbl2">5 · What to avoid this week</div>
              <ul
                style={{
                  margin: '10px 0 0 18px',
                  fontSize: '13.5px',
                  color: 'var(--ink)',
                  lineHeight: 1.55,
                  display: 'grid',
                  gap: '6px',
                }}
              >
                {pack.plan.whatToAvoid.map((item, idx) => (
                  <li key={`avoid-${idx}`}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="card">
              <div className="lbl2">6 · Your 7-day check-in</div>
              <div
                className="vp"
                style={{padding: '10px 0 0', gridTemplateColumns: '38px 1fr'}}
              >
                <span
                  className="ib"
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '11px',
                    background: 'var(--gold-soft)',
                    color: 'var(--gold-ink)',
                  }}
                >
                  <Icon name="bell" />
                </span>
                <div>
                  <b style={{fontSize: '15px'}}>
                    Check-in on {formatCheckInDate(pack.checkInDate)}
                  </b>
                  <span style={{marginTop: '4px', lineHeight: 1.5}}>
                    {pack.plan.checkInQuestion}
                  </span>
                </div>
              </div>
            </div>

            <div className="card ink">
              <div className="ct">
                {pack.product === 'clarity_pack_call'
                  ? 'Your guide call is included'
                  : 'Want help with the next step?'}
              </div>
              <div className="cs">
                {pack.product === 'clarity_pack_call'
                  ? 'Book your 20-minute call with Tvisha, who has already read your plan.'
                  : 'Talk it through with Tvisha, who has read your plan.'}
              </div>
              <button
                type="button"
                className="btn gold"
                style={{marginTop: '12px'}}
                onClick={() => setTab('guide')}
              >
                {pack.product === 'clarity_pack_call'
                  ? 'Book your included guide call'
                  : 'Talk to a guide · ₹499'}
              </button>
            </div>

            <button
              type="button"
              className="lnk"
              style={{justifySelf: 'center'}}
              onClick={() => openOverlay('chart')}
            >
              View my birth chart
            </button>
          </>
        )}

        {/* 5) Pre-unlock state (free summary + Clarity Pack Rs 499 paywall CTA) */}
        {!state.packGenerating && !state.paid && data && (
          <>
            <div className="card">
              <div className="lbl2">Your pattern</div>
              <div className="big" style={{marginTop: '6px'}}>
                {state.summary?.headline ?? data.headline}
              </div>
              {state.summary && state.summary.whyFacts.length > 0 && (
                <ul
                  style={{
                    margin: '10px 0 0 18px',
                    fontSize: '13.5px',
                    color: 'var(--mut)',
                    lineHeight: 1.55,
                  }}
                >
                  {state.summary.whyFacts.map((w) => (
                    <li key={w.text}>{w.text}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card">
              <div className="ct">Your Clarity Pack includes</div>
              {PLAN_INCLUDES.map((item) => (
                <div
                  className="vp"
                  key={item}
                  style={{padding: '8px 0', gridTemplateColumns: '30px 1fr'}}
                >
                  <span
                    className="ib"
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '9px',
                      background: 'var(--green-soft)',
                      color: 'var(--green)',
                    }}
                  >
                    <Icon name="check" />
                  </span>
                  <b style={{fontSize: '14px', fontWeight: 500}}>{item}</b>
                </div>
              ))}
              <button
                type="button"
                className="btn gold"
                style={{marginTop: '8px'}}
                onClick={() => openPay('plan')}
              >
                Unlock my plan · ₹499
                <small>Or ₹999 with a 20-minute guide call</small>
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
};
