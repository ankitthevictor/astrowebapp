import React, {useEffect, useState} from 'react';
import {BRAND_NAME} from '../../../config/brand';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {AskApiResponse} from '../../types/divtara';
import {Icon} from '../SvgSprites';

export const AskTab: React.FC = () => {
  const {state, askQuestion, setTab, openPay, showToast} = useAppStore();
  const [data, setData] = useState<AskApiResponse | null>(null);
  const [input, setInput] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getAsk(state.sit)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit]);

  const A = state.ask;
  const canAsk = !A.used || A.extra > 0;
  const situationLabel = data?.situationLabel ?? 'career';
  const suggestions = data?.suggestions ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tx = input.trim();
    if (!tx) {
      showToast('Type a question, or tap one below.');
      return;
    }
    setInput('');
    void askQuestion(tx, 0);
  };

  return (
    <>
      <div className="pgt">
        <h1>Ask {BRAND_NAME}</h1>
        <p>A clear answer and one next step. Not vague, not scary.</p>
      </div>

      <div className="sec">
        <div className="card fitwide">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '10px',
            }}
          >
            <span className={`chip ${canAsk ? 'ok' : 'g'}`}>
              {!A.used
                ? '1 free question today'
                : A.extra > 0
                  ? `${A.extra} questions left`
                  : 'Free question used today'}
            </span>
            <span className="cs" style={{margin: 0, fontSize: '12px'}}>
              Resets at midnight
            </span>
          </div>

          <form className="askbar" onSubmit={handleSubmit}>
            <input
              className="inp"
              id="f-ask"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask about ${situationLabel.toLowerCase()}`}
              maxLength={120}
              aria-label="Your question"
            />
            <button type="submit" aria-label="Ask">
              <Icon name="ask" />
            </button>
          </form>

          <div className="opts" style={{marginTop: '12px'}}>
            {suggestions.map((q, idx) => (
              <button
                key={q}
                type="button"
                className="opt"
                onClick={() => void askQuestion(q, idx)}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {A.thinking ? (
          <div className="card fitwide">
            <div className="spin" style={{margin: '14px auto'}} />
            <p className="cs" style={{textAlign: 'center'}}>
              Reading your chart and what you told us…
            </p>
          </div>
        ) : A.cur ? (
          <div className="qa fitwide" style={{gridColumn: '1 / -1'}}>
            <div className="qb">{A.cur.q}</div>
            <div className="card ans">
              <div className="k" style={{marginTop: 0}}>
                Short answer
              </div>
              <h3>{A.cur.short}</h3>

              <div className="k">Why</div>
              <p>
                {A.cur.why.map((line, idx) => (
                  <React.Fragment key={line}>
                    {idx > 0 && <br />}
                    {line}
                  </React.Fragment>
                ))}
              </p>

              <div className="k">Do this next</div>
              <ol>
                {A.cur.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>

              <div className="k">Timing</div>
              <p style={{color: 'var(--ink)', fontWeight: 600}}>{A.cur.timing}</p>

              <div className="two" style={{marginTop: '14px'}}>
                <button
                  type="button"
                  className="btn gold"
                  style={{padding: '12px', minHeight: '44px'}}
                  onClick={() => showToast('Noted. Your guide will see that this fits.')}
                >
                  Fits me
                </button>
                <button
                  type="button"
                  className="btn line"
                  style={{padding: '12px', minHeight: '44px'}}
                  onClick={() => showToast('Thanks. Your guide will adjust.')}
                >
                  Not quite
                </button>
              </div>
            </div>

            <div className="card ink">
              <div className="ct">Want to talk it through?</div>
              <div className="cs">Tvisha has read this answer and your plan.</div>
              <button
                type="button"
                className="btn gold"
                style={{marginTop: '12px'}}
                onClick={() => setTab('guide')}
              >
                Talk to a guide · ₹499
              </button>
            </div>
          </div>
        ) : null}

        {A.hist.length > 1 && (
          <div className="card fitwide" style={{gridColumn: '1 / -1'}}>
            <div className="ct" style={{fontSize: '14.5px'}}>
              Your earlier questions
            </div>
            {A.hist
              .slice(0, -1)
              .reverse()
              .map((q, idx) => (
                <div className="cs" key={`${q}-${idx}`} style={{margin: '6px 0 0'}}>
                  {q}
                </div>
              ))}
          </div>
        )}

        {A.used && A.extra < 1 && (
          <div className="card gold fitwide" style={{gridColumn: '1 / -1'}}>
            <div className="ct">More questions?</div>
            <div className="cs" style={{color: 'var(--ink)'}}>
              Come back tomorrow for another free one, or add five now. Same question, same
              answer, every time.
            </div>
            <button
              type="button"
              className="btn"
              style={{marginTop: '12px'}}
              onClick={() => openPay('asks')}
            >
              Add 5 questions · ₹99
            </button>
          </div>
        )}
      </div>
    </>
  );
};
