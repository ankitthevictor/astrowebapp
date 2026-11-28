import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {HomeApiResponse, RangeKey} from '../../types/divtara';
import {FitCard} from '../FitCard';
import {Icon} from '../SvgSprites';
import {TodayCard} from '../TodayCard';

const RANGE_OPTIONS: [RangeKey, string][] = [
  ['today', 'Today'],
  ['week', 'This week'],
  ['month', 'This month'],
];

const RANGE_TITLE: Record<RangeKey, string> = {
  today: 'Your day at a glance',
  week: 'Your week at a glance',
  month: 'Your month at a glance',
};

export const HomeTab: React.FC = () => {
  const {
    state,
    initials,
    greeting,
    setTab,
    setRange,
    openOverlay,
    openPay,
    togglePractice,
    showToast,
  } = useAppStore();

  const [data, setData] = useState<HomeApiResponse | null>(null);
  const sitCtx = state.ctx[state.sit];
  const ctxKey = sitCtx.join(',');

  const rawTaraQuality = state.chart?.daily?.taraBala?.quality;
  const taraQuality: 'supportive' | 'cautious' | undefined =
    rawTaraQuality === 'supportive'
      ? 'supportive'
      : rawTaraQuality === 'needs care'
        ? 'cautious'
        : undefined;
  const chandrashtama = state.chart?.daily?.chandrashtama;
  const sadeSati = state.chart?.transits?.sadeSati?.active;

  useEffect(() => {
    let active = true;
    api
      .getHome({
        situation: state.sit,
        ctx: sitCtx,
        range: state.range,
        mood: state.today.mood,
        name: state.name,
        taraQuality,
        chandrashtama,
        sadeSati,
      })
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [
    state.sit,
    ctxKey,
    state.range,
    state.today.mood,
    state.name,
    taraQuality,
    chandrashtama,
    sadeSati,
  ]);

  const packDoneCount = state.pack?.stepCompletions
    ? state.pack.stepCompletions.filter(Boolean).length
    : state.steps.filter(Boolean).length;
  const totalSteps = state.pack ? 5 : 3;
  const displayName = state.name.trim() || 'Friend';

  return (
    <>
      <div className="hdr">
        <div className="row">
          <div>
            <div className="hi">{greeting}</div>
            <div className="name">{displayName}</div>
          </div>
          <button
            type="button"
            className="av"
            aria-label="Your profile"
            onClick={() => openOverlay('profile')}
          >
            {initials}
          </button>
        </div>

        {state.member ? (
          <div style={{marginTop: '16px', display: 'flex', gap: '8px'}}>
            <span className="chip g">{data?.circle.badge ?? 'Guide Circle'}</span>
            <span
              className="chip"
              style={{background: 'rgba(255,255,255,.14)', color: '#fff'}}
            >
              {data?.circle.weekLabel ?? 'Week 2 with Tvisha'}
            </span>
          </div>
        ) : state.paid ? (
          <div style={{marginTop: '16px'}}>
            <span className="chip g">
              {state.pack?.status === 'released'
                ? 'Clarity Pack ready'
                : state.pack || state.packGenerating
                  ? 'Clarity Pack · in review'
                  : 'Clarity Pack unlocked'}
            </span>
          </div>
        ) : (
          <div style={{marginTop: '16px'}}>
            <span
              className="chip"
              style={{background: 'rgba(255,255,255,.14)', color: '#fff'}}
            >
              Free summary
            </span>
          </div>
        )}
      </div>

      {data && (
        <div className="sec">
          <TodayCard daily={data.daily} />

          <div className="card">
            <div className="ct">{RANGE_TITLE[state.range]}</div>
            <div className="seg" role="group" aria-label="Range">
              {RANGE_OPTIONS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={state.range === key}
                  onClick={() => setRange(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {data.rangeMetrics.map((metric) => (
              <div className="dm" key={metric.area}>
                <b>{metric.area}</b>
                <span className="t">{metric.text}</span>
                <span className="dots" aria-label={`${metric.score} of 5`}>
                  {[1, 2, 3, 4, 5].map((dot) => (
                    <i key={dot} className={dot <= metric.score ? 'on' : ''} />
                  ))}
                </span>
              </div>
            ))}
            <p className="cs" style={{fontSize: '12px'}}>
              Each line ends in something you can do. No scores, no fear.
            </p>
          </div>

          <div className="card">
            <div className="lbl2">Your people</div>
            <div className="ppl">
              {data.people.map((person) => (
                <button
                  key={person.name}
                  type="button"
                  onClick={() =>
                    openOverlay(person.kind === 'self' ? 'chart' : 'report:match')
                  }
                >
                  <span
                    className="av"
                    style={
                      person.gradient
                        ? {background: person.gradient, color: person.textColor}
                        : undefined
                    }
                  >
                    {person.kind === 'self' ? initials : person.initial}
                  </span>
                  {person.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  showToast('Add a family member with their name and birth details.')
                }
              >
                <span className="av add">+</span>
                Add
              </button>
            </div>
            <p className="cs" style={{fontSize: '12.5px'}}>
              See where two charts fit easily and where you will need to talk.
            </p>
          </div>

          {!state.paid ? (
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
                    {state.summary.whyFacts.map((item) => (
                      <li key={item.text} style={{marginTop: '4px'}}>
                        {item.text}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="chips" style={{marginTop: '12px'}}>
                  {(state.summary?.chips
                    ? state.summary.chips
                    : state.chart
                      ? [
                          state.chart.input.timeConfidence === 'unknown'
                            ? 'Rising · time needed'
                            : state.chart.input.timeConfidence === 'approximate'
                              ? `${state.chart.ascendant.sign} rising (approx.)`
                              : `${state.chart.ascendant.sign} rising`,
                          `${state.chart.planets.Moon.sign} Moon`,
                          `Life number ${state.chart.lifePath.number}`,
                        ]
                      : data.badges
                  ).map((badge) => (
                    <span className="chip" key={badge}>
                      {badge}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  className="lnk"
                  onClick={() => openOverlay('chart')}
                >
                  View my birth chart
                </button>
              </div>

              <FitCard checkLine={state.summary?.fitLine ?? data.checkLine} />

              <div className="card">
                <div className="ct">Your plan is ready</div>
                <div className="lockbox" style={{marginTop: '10px'}}>
                  <div className="gh">
                    <i style={{width: '85%'}} />
                    <i style={{width: '70%'}} />
                    <i style={{width: '78%'}} />
                  </div>
                  <div className="vl">
                    <span>
                      <Icon name="lock" />3 options · 7-day plan · guide review
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn gold"
                  style={{marginTop: '12px'}}
                  onClick={() => openPay('plan')}
                >
                  Unlock my plan · ₹499
                  <small>Reviewed by a human guide</small>
                </button>
              </div>
            </>
          ) : !state.member ? (
            <>
              <div className="card">
                <div className="ct">
                  {state.packGenerating
                    ? 'Preparing your Clarity Pack'
                    : state.pack && state.pack.status !== 'released'
                      ? 'Your guide is reviewing your plan'
                      : 'Your Clarity Pack'}
                </div>
                <div className="cs">
                  {state.packGenerating
                    ? 'Matching your birth details, real-life context, and 7-day steps.'
                    : state.pack && state.pack.status !== 'released'
                      ? 'A real guide checks every plan before it reaches you.'
                      : `${packDoneCount} of ${totalSteps} steps done`}
                </div>
                {(!state.pack || state.pack.status === 'released') && !state.packGenerating && (
                  <div className="prog" style={{margin: '10px 0 12px'}}>
                    <i style={{width: `${(packDoneCount / totalSteps) * 100}%`}} />
                  </div>
                )}
                <button
                  type="button"
                  className="btn"
                  style={{marginTop: state.pack && state.pack.status !== 'released' ? '12px' : 0}}
                  onClick={() => setTab('plan')}
                >
                  {state.pack && state.pack.status !== 'released'
                    ? 'View review status'
                    : 'Continue my plan'}
                </button>
              </div>

              <div className="card">
                <div style={{display: 'flex', gap: '12px', alignItems: 'center'}}>
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '13px',
                      background: 'var(--gold-soft)',
                      display: 'grid',
                      placeItems: 'center',
                      color: 'var(--gold-ink)',
                    }}
                  >
                    <Icon name="cal" />
                  </div>
                  <div>
                    <div className="cs" style={{margin: 0}}>
                      Your best window
                    </div>
                    <div className="ct">{data.bestWindow}</div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div style={{display: 'flex', gap: '12px', alignItems: 'center'}}>
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '13px',
                      background: 'var(--soft)',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <Icon name="bell" />
                  </div>
                  <div>
                    <div className="ct" style={{fontSize: '14.5px'}}>
                      {state.pack?.checkInDate
                        ? `Check-in on ${state.pack.checkInDate}`
                        : data.checkInDate}
                    </div>
                    <div className="cs" style={{margin: 0}}>
                      {state.pack?.plan.checkInQuestion ?? data.checkInText}
                    </div>
                  </div>
                </div>
              </div>

              <div className="card ink">
                <div className="ct">Want to talk it through?</div>
                <div className="cs">
                  A 20-minute call with Tvisha, who has read your plan.
                </div>
                <button
                  type="button"
                  className="btn gold"
                  style={{marginTop: '12px'}}
                  onClick={() => setTab('guide')}
                >
                  Talk to a guide · ₹499
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="card ink">
                <div className="cs" style={{margin: 0}}>
                  Next call
                </div>
                <div className="big" style={{color: '#fff', marginTop: '2px'}}>
                  {data.circle.nextCallDate}
                </div>
                <div className="cs">{data.circle.nextCallSub}</div>
                <div className="two" style={{marginTop: '12px'}}>
                  <button
                    type="button"
                    className="btn gold"
                    style={{minHeight: '44px', padding: '11px'}}
                    onClick={() => setTab('guide')}
                  >
                    Message Tvisha
                  </button>
                  <button
                    type="button"
                    className="btn line"
                    style={{
                      minHeight: '44px',
                      padding: '11px',
                      background: 'transparent',
                      color: '#fff',
                      borderColor: '#8A8DB0',
                    }}
                    onClick={() => showToast('Added to your calendar')}
                  >
                    Add to calendar
                  </button>
                </div>
              </div>

              <div className="card">
                <div style={{display: 'flex', gap: '14px', alignItems: 'center'}}>
                  <div
                    className="ring2"
                    style={{
                      background: `conic-gradient(var(--green) ${(state.practice / 6) * 100}%, #E4E2F0 0)`,
                    }}
                  >
                    <i>{state.practice}/6</i>
                  </div>
                  <div style={{flex: 1}}>
                    <div className="ct" style={{fontSize: '15px'}}>
                      {data.circle.practiceLabel}
                    </div>
                    <div className="cs" style={{margin: '2px 0 0'}}>
                      This month’s practice
                    </div>
                  </div>
                </div>
                <div style={{display: 'flex', gap: '8px', marginTop: '12px'}}>
                  {[0, 1, 2, 3, 4, 5].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="step"
                      style={{width: '36px', padding: 0, display: 'block', border: 0}}
                      aria-pressed={idx < state.practice}
                      aria-label={`Conversation ${idx + 1}`}
                      onClick={() => togglePractice(idx)}
                    >
                      <span
                        className="cb"
                        style={{width: '34px', height: '34px', borderRadius: '50%'}}
                      >
                        <Icon name="check" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="h2 fitwide" style={{paddingLeft: '4px'}}>
                Road ahead
              </div>
              <div className="card">
                <div className="timeline">
                  {data.circle.roadAhead.map((item) => (
                    <div className="tl" key={item.date}>
                      <div className="dt">{item.date}</div>
                      <div>
                        <b>{item.title}</b>
                        <span>{item.subtitle}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <div className="lbl2">From Tvisha</div>
                <div className="wam" style={{marginTop: '8px'}}>
                  {data.circle.tvishaMessage}
                </div>
                <div style={{display: 'flex', gap: '8px', marginTop: '10px'}}>
                  <button
                    type="button"
                    className="chip g"
                    style={{padding: '8px 14px'}}
                    onClick={() => setTab('guide')}
                  >
                    Yes, call me
                  </button>
                  <button
                    type="button"
                    className="chip"
                    style={{padding: '8px 14px'}}
                    onClick={() => showToast('Okay, Tvisha will keep your slot open')}
                  >
                    Later
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
};
