import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {DailyNotePayload} from '../../types/divtara';
import {Icon, LogoSvg} from '../SvgSprites';
import {WeekRow} from '../WeekRow';
import {OverlayTopBar} from './OverlayTopBar';

export const TodayNoteOverlay: React.FC = () => {
  const {
    state,
    greeting,
    selectMood,
    revealTodayCard,
    completeTodayNote,
    closeTodayNote,
    showToast,
  } = useAppStore();
  const [data, setData] = useState<DailyNotePayload | null>(null);
  const sitCtx = state.ctx[state.sit];
  const ctxKey = sitCtx.join(',');

  useEffect(() => {
    let active = true;
    api
      .getToday({
        situation: state.sit,
        ctx: sitCtx,
        mood: state.today.mood,
      })
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit, ctxKey, state.today.mood]);

  const displayName = state.name.trim() || 'Friend';
  const stage = state.today.stage;

  if (!data) {
    return <OverlayTopBar title="Today’s note" />;
  }

  if (stage === 0) {
    return (
      <>
        <OverlayTopBar title="Today’s note" />
        <div className="sec" style={{marginTop: '20px'}}>
          <div>
            <div className="lbl2">{data.dateLabel}</div>
            <h1 className="big" style={{fontSize: '26px', marginTop: '4px'}}>
              {greeting}, {displayName}. How are you today?
            </h1>
            <p className="cs">One tap. Your note changes with your mood.</p>
          </div>
          <div className="mood">
            {data.moods.map((m, idx) => (
              <button
                key={m.label}
                type="button"
                aria-pressed={state.today.mood === idx}
                onClick={() => selectMood(idx)}
              >
                <b>{m.emoji}</b>
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </>
    );
  }

  if (stage === 1) {
    return (
      <>
        <OverlayTopBar title="Today’s note" />
        <div className="sec" style={{marginTop: '20px'}}>
          <h1 className="big" style={{fontSize: '24px', textAlign: 'center'}}>
            Today’s card for you
          </h1>
          <button
            type="button"
            className="dcard"
            aria-label="Reveal today’s card"
            onClick={revealTodayCard}
          >
            <LogoSvg className="lg" />
            <div className="tap">Tap to reveal</div>
          </button>
        </div>
      </>
    );
  }

  if (stage === 2) {
    return (
      <>
        <OverlayTopBar title="Today’s note" />
        <div className="sec" style={{marginTop: '14px'}}>
          <div className="dcard rev" style={{height: 'auto', minHeight: '230px'}}>
            <div>
              <div className="lbl2">Carry this today</div>
              <div className="big" style={{marginTop: '8px'}}>
                {data.line}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="ct">Why today</div>
            <div className="cs">{data.ins}</div>
          </div>

          <div className="card gold">
            <div className="lbl2">One small thing</div>
            <div className="ct" style={{marginTop: '6px'}}>
              {data.act}
            </div>
          </div>

          <div className="card">
            <div style={{display: 'flex', gap: '12px', alignItems: 'center'}}>
              <span
                className="ib"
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
              </span>
              <div>
                <div className="ct" style={{fontSize: '14.5px'}}>
                  Good hour: {data.hour}
                </div>
                <div className="cs" style={{margin: 0}}>
                  {data.hl}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="fixed">
          <button type="button" className="btn gold" onClick={completeTodayNote}>
            I’ll do it today
          </button>
          <button
            type="button"
            className="btn line"
            onClick={() => showToast('Card saved. Share it on WhatsApp or Instagram.')}
          >
            Share today’s card
          </button>
        </div>
      </>
    );
  }

  const nextStreak = state.streak + 1;

  return (
    <>
      <OverlayTopBar title="Today’s note" />
      <div className="sec" style={{marginTop: '30px', textAlign: 'center'}}>
        <svg className="okc" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="29" />
          <path d="M19 33l9 9 17-19" />
        </svg>
        <h1 className="big" style={{fontSize: '26px'}}>
          {nextStreak} day streak
        </h1>
        <p className="cs">See you tomorrow at 8:00 AM, {displayName}.</p>
        <div style={{margin: '0 auto', width: '100%', maxWidth: '430px'}}>
          <WeekRow todayDone />
        </div>

        <div className="card" style={{textAlign: 'left'}}>
          <div className="rwd">
            <span className="gift">🎁</span>
            <div style={{flex: 1}}>
              <div className="ct" style={{fontSize: '14.5px'}}>
                {7 - nextStreak} more days to a free Timing Check
              </div>
              <div className="prog gd" style={{marginTop: '6px'}}>
                <i style={{width: `${(nextStreak / 7) * 100}%`}} />
              </div>
            </div>
          </div>
        </div>

        <div className="card" style={{textAlign: 'left'}}>
          <div className="lbl2">{data.tomorrowLabel}</div>
          <div className="cs" style={{color: 'var(--ink)'}}>
            {data.tomorrowText}
          </div>
        </div>
      </div>

      <div className="fixed">
        <button type="button" className="btn" onClick={closeTodayNote}>
          Back to home
        </button>
      </div>
    </>
  );
};
