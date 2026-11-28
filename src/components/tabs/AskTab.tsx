import React, {useEffect, useState} from 'react';
import {BRAND_NAME} from '../../../config/brand';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {AskApiResponse} from '../../types/divtara';
import {Icon} from '../SvgSprites';

const MAX_QUESTION_LEN = 280;

const TOPIC_LABELS: Record<string, string> = {
  career: 'Career',
  money: 'Money',
  relationships: 'Relationships',
  family: 'Family',
  'health-general': 'Energy & pace',
  study: 'Study',
  move: 'Move',
  other: 'Guidance',
  off_topic: 'Outside scope',
};

export const AskTab: React.FC = () => {
  const {
    state,
    askQuestion,
    selectAskHistoryItem,
    refreshAskState,
    setTab,
    showToast,
  } = useAppStore();
  const [fallbackChips, setFallbackChips] = useState<AskApiResponse | null>(null);
  const [input, setInput] = useState('');

  useEffect(() => {
    if (state.uid) {
      void refreshAskState();
      return;
    }
    let active = true;
    api
      .getAsk(state.sit)
      .then((res) => {
        if (active) setFallbackChips(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit, state.uid, refreshAskState]);

  const askState = state.askState;
  const freeUsedToday = Boolean(askState?.freeUsedToday || state.askQuotaExceeded || state.ask.used);
  const situationLabel = askState?.situationLabel ?? fallbackChips?.situationLabel ?? 'your situation';
  const suggestions = askState?.suggestions ?? fallbackChips?.suggestions ?? [];
  const history = askState?.history ?? [];
  const activeRecord = state.askCurrentRecord;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tx = input.trim();
    if (!tx) {
      showToast('Type a question, or tap one below.');
      return;
    }
    if (tx.length > MAX_QUESTION_LEN) {
      showToast(`Please keep your question under ${MAX_QUESTION_LEN} characters.`);
      return;
    }
    setInput('');
    void askQuestion(tx, 0);
  };

  return (
    <>
      <div className="pgt">
        <h1>Ask {BRAND_NAME}</h1>
        <p>One grounded question a day. Clear, calm, and practical.</p>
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
            <span className={`chip ${!freeUsedToday ? 'ok' : 'g'}`}>
              {!freeUsedToday ? '1 free question today' : 'Free question used today'}
            </span>
            <span className="cs" style={{margin: 0, fontSize: '12px'}}>
              Resets at midnight IST
            </span>
          </div>

          <form className="askbar" onSubmit={handleSubmit}>
            <input
              className="inp"
              id="f-ask"
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, MAX_QUESTION_LEN))}
              placeholder={`Ask about ${situationLabel.toLowerCase()} (up to ${MAX_QUESTION_LEN} chars)`}
              maxLength={MAX_QUESTION_LEN}
              aria-label="Your question"
            />
            <button type="submit" aria-label="Ask" disabled={state.ask.thinking}>
              <Icon name="ask" />
            </button>
          </form>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: '6px',
              fontSize: '11.5px',
              color: 'var(--mut)',
            }}
          >
            <span>Asking the same question today shows your saved answer.</span>
            <span>
              {input.length}/{MAX_QUESTION_LEN}
            </span>
          </div>

          {suggestions.length > 0 && (
            <div className="opts" style={{marginTop: '12px'}}>
              {suggestions.map((q, idx) => (
                <button
                  key={q}
                  type="button"
                  className="opt"
                  disabled={state.ask.thinking}
                  onClick={() => void askQuestion(q, idx)}
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>

        {state.ask.thinking ? (
          <div className="card fitwide">
            <div className="spin" style={{margin: '14px auto'}} />
            <p className="cs" style={{textAlign: 'center'}}>
              Reading your chart, situation, and plan…
            </p>
          </div>
        ) : activeRecord ? (
          <div className="qa fitwide" style={{gridColumn: '1 / -1'}}>
            <div className="qb">{activeRecord.question}</div>

            {activeRecord.offTopic ? (
              <div className="card" style={{borderColor: 'var(--gold)'}}>
                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px'}}>
                  <span className="chip g">Gentle redirect</span>
                  <span className="chip ok">Free question kept</span>
                </div>
                <p style={{color: 'var(--ink)', lineHeight: 1.55, margin: 0}}>
                  {activeRecord.redirectMessage}
                </p>
              </div>
            ) : activeRecord.answer ? (
              <div className="card ans">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '10px',
                    gap: '8px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span className="chip">
                    {TOPIC_LABELS[activeRecord.topic] ?? 'Guidance'}
                  </span>
                  {state.askLastCached && (
                    <span className="chip ok">Saved from earlier today</span>
                  )}
                </div>

                <div className="k" style={{marginTop: 0}}>
                  What is happening
                </div>
                <p style={{color: 'var(--ink)', marginTop: '4px'}}>
                  {activeRecord.answer.whatIsHappening}
                </p>

                <div className="k">One thing to do</div>
                <p style={{color: 'var(--ink)', fontWeight: 600, marginTop: '4px'}}>
                  {activeRecord.answer.oneThingToDo}
                </p>

                <div className="k">What to watch</div>
                <p style={{color: 'var(--ink)', marginTop: '4px'}}>
                  {activeRecord.answer.whatToWatch}
                </p>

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
                    onClick={() => showToast('Thanks. Your guide will keep that in mind.')}
                  >
                    Not quite
                  </button>
                </div>
              </div>
            ) : null}

            <div className="card ink">
              <div className="ct">Want to talk it through?</div>
              <div className="cs">A Divtara guide can read your plan and walk through your options live.</div>
              <button
                type="button"
                className="btn gold"
                style={{marginTop: '12px'}}
                onClick={() => setTab('guide')}
              >
                Request a Guide call · ₹499
              </button>
            </div>
          </div>
        ) : state.ask.cur ? (
          <div className="qa fitwide" style={{gridColumn: '1 / -1'}}>
            <div className="qb">{state.ask.cur.q}</div>
            <div className="card ans">
              <div className="k" style={{marginTop: 0}}>
                What is happening
              </div>
              <h3>{state.ask.cur.short}</h3>
              <div className="k">One thing to do</div>
              <ol>
                {state.ask.cur.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <div className="k">What to watch</div>
              <p style={{color: 'var(--ink)', fontWeight: 600}}>{state.ask.cur.timing}</p>
            </div>
          </div>
        ) : null}

        {freeUsedToday && (
          <div className="card gold fitwide" style={{gridColumn: '1 / -1'}}>
            <div className="ct">
              {state.askQuotaMessage || 'Your free question resets tomorrow'}
            </div>
            <div className="cs" style={{color: 'var(--ink)'}}>
              You get one fresh free question every day at midnight IST. If you want to unpack a
              bigger choice right now, book a 20-minute Guide call.
            </div>
            <button
              type="button"
              className="btn"
              style={{marginTop: '12px'}}
              onClick={() => setTab('guide')}
            >
              Talk to a guide · ₹499
            </button>
          </div>
        )}

        {history.length > 0 && (
          <div className="card fitwide" style={{gridColumn: '1 / -1'}}>
            <div className="ct" style={{fontSize: '14.5px', marginBottom: '8px'}}>
              Your Ask history
            </div>
            <div style={{display: 'grid', gap: '8px'}}>
              {history.map((item) => {
                const isSelected = activeRecord?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectAskHistoryItem(item)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      border: isSelected ? '1.5px solid var(--gold)' : '1px solid var(--line)',
                      background: isSelected ? 'var(--gold-soft)' : 'var(--bg)',
                      cursor: 'pointer',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '8px',
                        alignItems: 'center',
                        marginBottom: '4px',
                      }}
                    >
                      <span className="cs" style={{margin: 0, fontSize: '11.5px'}}>
                        {item.dateIst}
                      </span>
                      <span className={`chip ${item.offTopic ? 'g' : ''}`} style={{fontSize: '11px'}}>
                        {item.offTopic ? 'Redirected' : (TOPIC_LABELS[item.topic] ?? 'Guidance')}
                      </span>
                    </div>
                    <div style={{color: 'var(--ink)', fontSize: '13.5px', fontWeight: 500}}>
                      {item.question}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </>
  );
};
