import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {GuideApiResponse} from '../../types/divtara';
import {Icon} from '../SvgSprites';

export const GuideTab: React.FC = () => {
  const {
    state,
    setSlot,
    sendChatReply,
    openOverlay,
    openPay,
    setTab,
    showToast,
  } = useAppStore();
  const [data, setData] = useState<GuideApiResponse | null>(null);
  const [preCallQuestion, setPreCallQuestion] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getGuide(state.sit, state.name)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit, state.name]);

  const guideCard = data && (
    <div className="card">
      <div style={{display: 'flex', gap: '14px', alignItems: 'center'}}>
        <div className="av" style={{width: '64px', height: '64px', fontSize: '22px'}}>
          {data.guide.initials}
        </div>
        <div>
          <div className="ct" style={{fontSize: '18px'}}>
            {data.guide.name}
          </div>
          <div className="cs" style={{margin: 0}}>
            {data.guide.role}
          </div>
          <div className="chips" style={{marginTop: '6px'}}>
            {data.guide.languages.map((lang) => (
              <span className="chip" key={lang}>
                {lang}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="pgt">
        <h1>Guide</h1>
        <p>{state.member ? 'Your guide, Tvisha' : 'Talk to a real person'}</p>
      </div>

      {data && (
        <div className="sec">
          {state.member ? (
            <>
              {guideCard}
              <div className="card">
                <div style={{display: 'grid', gap: '8px'}}>
                  <div className="wam">{data.memberIntroMessage}</div>
                  {state.chat && (
                    <>
                      {state.chat.map((msg, idx) => (
                        <div className="wam me" key={`${msg}-${idx}`}>
                          {msg}
                        </div>
                      ))}
                      <div className="wam">{data.memberReplyMessage}</div>
                    </>
                  )}
                </div>
                {!state.chat && (
                  <div style={{display: 'flex', gap: '8px', marginTop: '10px'}}>
                    <button
                      type="button"
                      className="chip g"
                      style={{padding: '8px 14px'}}
                      onClick={() => sendChatReply('Yes, call me on Sunday')}
                    >
                      Yes, call me
                    </button>
                    <button
                      type="button"
                      className="chip"
                      style={{padding: '8px 14px'}}
                      onClick={() => sendChatReply('Let me think, thank you')}
                    >
                      Later
                    </button>
                  </div>
                )}
              </div>

              <div className="card">
                <div className="ct">Next call</div>
                <div className="cs">{data.nextCallLabel}</div>
              </div>
            </>
          ) : state.callDone ? (
            <>
              <div className="card green">
                <div className="ct">Call complete</div>
                <div className="cs" style={{color: 'var(--ink)'}}>
                  Your next step: {data.callNote}
                </div>
              </div>
              <div className="card ink">
                <div className="ct">Keep Tvisha as your guide?</div>
                <div className="cs">
                  A call every month and a message before the dates that matter.
                </div>
                <button
                  type="button"
                  className="btn gold"
                  style={{marginTop: '12px'}}
                  onClick={() => openPay('circle')}
                >
                  Join Guide Circle · ₹699 a month
                </button>
                <div
                  className="cs"
                  style={{textAlign: 'center', marginTop: '8px', fontSize: '12px'}}
                >
                  Stop any time. Your plan stays free.
                </div>
              </div>
            </>
          ) : state.booked ? (
            <>
              {guideCard}
              <div className="card gold">
                <div className="lbl2">Your call</div>
                <div className="big" style={{marginTop: '4px'}}>
                  {data.slots[state.slot] ?? data.slots[0]}
                </div>
                <div className="cs" style={{color: 'var(--ink)'}}>
                  20 minutes · voice call
                </div>
                <button
                  type="button"
                  className="btn"
                  style={{
                    marginTop: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                  onClick={() => openOverlay('call')}
                >
                  <Icon name="phone" /> Join call
                </button>
              </div>

              <div className="card">
                <div className="ct">Before the call</div>
                <div className="cs">
                  Tvisha has read your plan and what you told us. You can add one question.
                </div>
                <div className="fld">
                  <input
                    className="inp"
                    value={preCallQuestion}
                    onChange={(e) => setPreCallQuestion(e.target.value)}
                    placeholder="One question for Tvisha (optional)"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              {guideCard}
              <div className="card">
                <div className="ct">What you get</div>
                {data.benefits.map((benefit) => (
                  <div
                    className="vp"
                    key={benefit}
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
                    <b style={{fontSize: '14px', fontWeight: 500}}>{benefit}</b>
                  </div>
                ))}
              </div>

              <div className="card">
                <div className="ct">Pick a time</div>
                <div className="opts" style={{marginTop: '10px'}}>
                  {data.slots.map((slot, idx) => (
                    <button
                      key={slot}
                      type="button"
                      className="opt"
                      aria-pressed={state.slot === idx}
                      onClick={() => setSlot(idx)}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="btn gold"
                onClick={() => {
                  if (state.paid) {
                    openPay('guide');
                  } else {
                    showToast('Unlock your plan first, so Tvisha can read it.');
                    setTab('plan');
                  }
                }}
              >
                Book call · ₹499
                <small>20 minutes · fixed price</small>
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
};
