import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {PlanApiResponse} from '../../types/divtara';
import {FitCard} from '../FitCard';
import {Icon} from '../SvgSprites';

const PLAN_INCLUDES = [
  'A 3-step plan for your situation',
  'What your chart and cards add',
  'Your best window to act',
  'A check-in date',
];

export const PlanTab: React.FC = () => {
  const {state, toggleStep, setTab, openOverlay, openPay} = useAppStore();
  const [data, setData] = useState<PlanApiResponse | null>(null);
  const sitCtx = state.ctx[state.sit];
  const ctxKey = sitCtx.join(',');

  useEffect(() => {
    let active = true;
    api
      .getPlan({situation: state.sit, ctx: sitCtx})
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit, ctxKey]);

  const doneCount = state.steps.filter(Boolean).length;

  return (
    <>
      <div className="pgt">
        <h1>My Plan</h1>
        <p>
          {data?.situationLabel ?? 'Career'}
          {state.paid ? ' · Clarity Pack' : ''}
        </p>
      </div>

      {data && (
        <div className="sec">
          {!state.paid ? (
            <>
              <div className="card">
                <div className="lbl2">Your pattern</div>
                <div className="big" style={{marginTop: '6px'}}>
                  {data.headline}
                </div>
              </div>

              <div className="card">
                <div className="ct">Your full plan includes</div>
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
                  Unlock my plan · ₹199
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="card">
                <div className="lbl2">1 · What we noticed</div>
                <div className="big" style={{marginTop: '6px'}}>
                  {data.headline}
                </div>
                <ul
                  style={{
                    margin: '10px 0 0 18px',
                    fontSize: '13.5px',
                    color: 'var(--mut)',
                    lineHeight: 1.55,
                  }}
                >
                  {data.why.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
                <div className="chips" style={{marginTop: '10px'}}>
                  {data.contextChips.map((chip) => (
                    <span className="chip" key={chip}>
                      {chip}
                    </span>
                  ))}
                </div>
              </div>

              <FitCard checkLine={data.checkLine} />

              <div className="card">
                <div className="lbl2">2 · What the cards add</div>
                <div style={{marginTop: '6px'}}>
                  {data.cards.map((card) => (
                    <div
                      className="vp"
                      key={card.title}
                      style={{padding: '8px 0', gridTemplateColumns: '34px 1fr'}}
                    >
                      <span
                        className="ib"
                        style={{width: '34px', height: '34px', borderRadius: '10px'}}
                      >
                        <Icon name="doc" />
                      </span>
                      <div>
                        <b style={{fontSize: '14.5px'}}>{card.title}</b>
                        <span>{card.meaning}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="cs" style={{fontSize: '12px'}}>
                  Questions to reflect on, not forecasts.
                </p>
              </div>

              <div className="card">
                <div className="lbl2">3 · Your life season</div>
                <div className="ct" style={{marginTop: '6px'}}>
                  {data.season.headline}
                </div>
                <div style={{marginTop: '12px'}}>
                  <div className="cs" style={{margin: '0 0 4px'}}>
                    {data.season.longPhaseLabel}
                  </div>
                  <div className="prog gd">
                    <i style={{width: `${data.season.longPhasePct}%`}} />
                  </div>
                </div>
                <div style={{marginTop: '10px'}}>
                  <div className="cs" style={{margin: '0 0 4px'}}>
                    {data.season.growthStretchLabel}
                  </div>
                  <div className="prog gd">
                    <i style={{width: `${data.season.growthStretchPct}%`}} />
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="lbl2">4 · Your steps · {doneCount} of 3</div>
                <div style={{marginTop: '4px'}}>
                  {data.steps.map((step, idx) => (
                    <button
                      key={step.text}
                      type="button"
                      className="step"
                      aria-pressed={state.steps[idx]}
                      onClick={() => toggleStep(idx)}
                    >
                      <span className="cb">
                        <Icon name="check" />
                      </span>
                      <span>
                        <em>{step.due}</em>
                        <b>{step.text}</b>
                      </span>
                    </button>
                  ))}
                </div>
                <p className="cs" style={{fontSize: '12px'}}>
                  {data.coachCredit}
                </p>
              </div>

              <div className="card">
                <div className="lbl2">5 · {data.windowHeading}</div>
                <div className="big" style={{marginTop: '6px'}}>
                  {data.windowRange}
                </div>
                <div className="winbox" style={{marginTop: '6px'}}>
                  <div className="months">
                    {data.months.map((m, idx) => (
                      <i key={`${m.letter}-${idx}`} className={m.phase} />
                    ))}
                  </div>
                  <div className="mlab">
                    {data.months.map((m, idx) => (
                      <span key={`${m.letter}-l-${idx}`}>{m.letter}</span>
                    ))}
                  </div>
                </div>
                <div className="legend">
                  <span>
                    <i style={{background: '#CDD0EA'}} />
                    Reflect
                  </span>
                  <span>
                    <i style={{background: '#F4C9B8'}} />
                    Build
                  </span>
                  <span>
                    <i style={{background: '#F2A93B'}} />
                    Commit
                  </span>
                  <span>
                    <i style={{background: '#1C1F4D'}} />
                    Move
                  </span>
                </div>
                <div
                  className="vp"
                  style={{padding: '12px 0 0', gridTemplateColumns: '34px 1fr'}}
                >
                  <span
                    className="ib"
                    style={{width: '34px', height: '34px', borderRadius: '10px'}}
                  >
                    <Icon name="bell" />
                  </span>
                  <div>
                    <b style={{fontSize: '14px'}}>{data.checkInDate}</b>
                    <span>{data.checkInText}</span>
                  </div>
                </div>
              </div>

              <div className="card ink">
                <div className="ct">Want help with the next step?</div>
                <div className="cs">Talk it through with Tvisha, who has read your plan.</div>
                <button
                  type="button"
                  className="btn gold"
                  style={{marginTop: '12px'}}
                  onClick={() => setTab('guide')}
                >
                  Talk to a guide · ₹499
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
        </div>
      )}
    </>
  );
};
