import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {DecisionSessionApiResponse} from '../../types/divtara';
import {OverlayTopBar} from './OverlayTopBar';

export const DecisionSessionOverlay: React.FC = () => {
  const {state, openPay} = useAppStore();
  const [data, setData] = useState<DecisionSessionApiResponse | null>(null);
  const [leanValue, setLeanValue] = useState<number>(0);
  const [hasSlid, setHasSlid] = useState(false);

  const sitCtx = state.ctx[state.sit];
  const ctxKey = sitCtx.join(',');

  useEffect(() => {
    let active = true;
    api
      .getSession({situation: state.sit, ctx: sitCtx})
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit, ctxKey]);

  const leanText = () => {
    if (!hasSlid || !data) {
      return 'Slide to show what matters more. Your guide will test it.';
    }
    if (Math.abs(leanValue) < 12) {
      return 'Evenly balanced. Your guide will help you see what tips it.';
    }
    const towards = (leanValue < 0 ? data.lean[0] : data.lean[1]).toLowerCase();
    return `You lean towards ${towards}. Your guide will test that gently.`;
  };

  return (
    <>
      <OverlayTopBar title="Decision Session" />
      {data && (
        <>
          <div className="sec">
            <div className="card">
              <div className="lbl2">Your question</div>
              <div className="big" style={{marginTop: '6px'}}>
                {data.question}
              </div>
            </div>

            <div className="card">
              <div className="ct">Which way do you lean?</div>
              <input
                type="range"
                min={-100}
                max={100}
                value={leanValue}
                aria-label="Which way do you lean"
                style={{marginTop: '6px'}}
                onChange={(e) => {
                  setHasSlid(true);
                  setLeanValue(Number(e.target.value));
                }}
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '12.5px',
                  color: 'var(--mut)',
                }}
              >
                <span>{data.lean[0]}</span>
                <span>{data.lean[1]}</span>
              </div>
              <p className="cs" style={{color: 'var(--ink)', minHeight: '40px'}}>
                {leanText()}
              </p>
            </div>

            <div className="card">
              <div className="ct">Who you meet</div>
              <div className="two" style={{marginTop: '10px'}}>
                {data.experts.map((expert) => (
                  <div key={expert.initials} style={{textAlign: 'center'}}>
                    <div
                      className="av"
                      style={{
                        margin: '0 auto 6px',
                        background: expert.gold ? 'var(--gold)' : undefined,
                      }}
                    >
                      {expert.initials}
                    </div>
                    <b style={{fontSize: '14px'}}>{expert.title}</b>
                    <div className="cs" style={{margin: 0}}>
                      {expert.subtitle}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="ct">The 60 minutes</div>
              {data.agenda.map((row) => (
                <div
                  className="tl"
                  key={row.minutes}
                  style={{gridTemplateColumns: '54px 1fr'}}
                >
                  <div className="dt">{row.minutes}</div>
                  <div style={{fontSize: '14px'}}>{row.label}</div>
                </div>
              ))}
              <p className="cs" style={{fontSize: '12px'}}>
                {data.disclaimer}
              </p>
            </div>
          </div>

          <div className="fixed">
            {state.sessionBooked ? (
              <button type="button" className="btn" disabled>
                Booked
              </button>
            ) : (
              <button
                type="button"
                className="btn gold"
                onClick={() => openPay('session')}
              >
                Book · {data.priceLabel}
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
};
