import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import {MOOD_OPTIONS, type DailyNotePayload, type MoodLabel} from '../../types/divtara';
import {Icon} from '../SvgSprites';
import {WeekRow} from '../WeekRow';
import {OverlayTopBar} from './OverlayTopBar';

const MOOD_EMOJI: Record<MoodLabel, string> = {
  Calm: '🌿',
  Okay: '🙂',
  Stretched: '🌊',
  Low: '🌧️',
  Hopeful: '☀️',
};

export const TodayNoteOverlay: React.FC = () => {
  const {
    state,
    currentStreak,
    shouldShowPushOptIn,
    submitDailyMood,
    completeTodayNote,
    closeTodayNote,
    openOverlay,
    enableDailyPushNotifications,
    dismissDailyPushPrompt,
    showToast,
  } = useAppStore();

  const [fallbackData, setFallbackData] = useState<DailyNotePayload | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);

  const sitCtx = state.ctx[state.sit];
  const ctxKey = sitCtx.join(',');

  useEffect(() => {
    if (state.dailyStatus?.todayNote) return;
    let active = true;
    api
      .getToday({
        situation: state.sit,
        ctx: sitCtx,
        mood: state.today.mood,
      })
      .then((res) => {
        if (active) setFallbackData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit, ctxKey, state.today.mood, state.dailyStatus?.todayNote]);

  const handleEnablePush = async () => {
    setEnablingPush(true);
    await enableDailyPushNotifications();
    setEnablingPush(false);
  };

  const pushOptInCard = shouldShowPushOptIn ? (
    <div className="card" style={{textAlign: 'left', borderColor: 'var(--gold)'}}>
      <div style={{display: 'flex', gap: '12px', alignItems: 'flex-start'}}>
        <span
          className="ib"
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '11px',
            background: 'var(--soft)',
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          <Icon name="bell" />
        </span>
        <div style={{flex: 1}}>
          <div className="ct" style={{fontSize: '14.5px'}}>
            Want a gentle 8:00 AM reminder?
          </div>
          <div className="cs" style={{marginTop: '2px'}}>
            One calm nudge when your daily note is ready. No spam, turn off any time.
          </div>
          <div style={{display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap'}}>
            <button
              type="button"
              className="chip g"
              disabled={enablingPush}
              onClick={handleEnablePush}
              style={{padding: '8px 14px', cursor: 'pointer'}}
            >
              {enablingPush ? 'Enabling…' : 'Remind me at 8 AM'}
            </button>
            <button
              type="button"
              className="chip"
              onClick={dismissDailyPushPrompt}
              style={{padding: '8px 14px', cursor: 'pointer'}}
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  const displayName = state.name.trim() || 'Friend';
  const stage = state.today.stage;
  const note = state.dailyStatus?.todayNote ?? null;
  const savedMood = state.dailyStatus?.todayMood?.mood ?? null;
  const weekDots = state.dailyStatus?.weekDots ?? null;
  const timingUnlocked = Boolean(state.dailyStatus?.timingCheckUnlocked || currentStreak >= 7);
  const progressCount = Math.min(7, currentStreak);
  const daysLeft = Math.max(0, 7 - progressCount);

  if (state.dailyNoteLoading && !note && !fallbackData) {
    return (
      <>
        <OverlayTopBar title="Today’s note" />
        <div className="sec" style={{marginTop: '40px', textAlign: 'center'}}>
          <div className="spin" style={{margin: '0 auto'}} />
          <p className="cs" style={{marginTop: '14px'}}>
            Preparing today’s note for you…
          </p>
        </div>
      </>
    );
  }

  const title = note?.title || fallbackData?.line || 'Take today one clear step at a time';
  const bodyLines =
    note?.body && note.body.length > 0
      ? note.body
      : fallbackData?.ins
        ? [fallbackData.ins]
        : ['Notice what feels steady today before making any big push.'];
  const action = note?.action || fallbackData?.act || 'Pick one small task and finish it calmly.';
  const reflectionQuestion =
    note?.reflectionQuestion || 'What is one small step that would make tonight feel lighter?';
  const goodHour = note?.goodHour || fallbackData?.hour || '10:30 – 11:45 AM';
  const goodHourLabel =
    note?.goodHourLabel || fallbackData?.hl || 'Best for a calm conversation';
  const dateLabel = note?.dateLabel || state.dailyStatus?.todayDateLabel || fallbackData?.dateLabel || 'Today';

  if (stage !== 3) {
    return (
      <>
        <OverlayTopBar title="Today’s note" />
        <div className="sec" style={{marginTop: '14px'}}>
          <div className="dcard rev" style={{height: 'auto', minHeight: '190px'}}>
            <div>
              <div className="lbl2">{dateLabel}</div>
              <div className="big" style={{marginTop: '8px'}}>
                {title}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="ct">For today</div>
            <div style={{display: 'grid', gap: '8px', marginTop: '6px'}}>
              {bodyLines.map((line, idx) => (
                <div key={`${idx}-${line.slice(0, 12)}`} className="cs" style={{margin: 0, color: 'var(--ink)'}}>
                  {line}
                </div>
              ))}
            </div>
          </div>

          <div className="card gold">
            <div className="lbl2">One small action for today</div>
            <div className="ct" style={{marginTop: '6px'}}>
              {action}
            </div>
          </div>

          <div className="card">
            <div className="lbl2">Reflection question</div>
            <div className="ct" style={{marginTop: '6px', fontWeight: 500}}>
              {reflectionQuestion}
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
                  flexShrink: 0,
                }}
              >
                <Icon name="bell" />
              </span>
              <div>
                <div className="ct" style={{fontSize: '14.5px'}}>
                  Good hour: {goodHour}
                </div>
                <div className="cs" style={{margin: 0}}>
                  {goodHourLabel}
                </div>
              </div>
            </div>
          </div>

          <div className="card" style={{borderColor: 'var(--gold)'}}>
            <div className="lbl2">Quick check-in</div>
            <div className="ct" style={{marginTop: '4px'}}>
              How are you feeling today?
            </div>
            <div className="cs" style={{marginTop: '2px'}}>
              One tap helps shape tomorrow’s note.
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                gap: '8px',
                marginTop: '12px',
              }}
            >
              {MOOD_OPTIONS.map((mood) => {
                const selected = savedMood === mood;
                return (
                  <button
                    key={mood}
                    type="button"
                    disabled={state.dailyMoodSaving}
                    aria-pressed={selected}
                    onClick={() => void submitDailyMood(mood)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '10px 4px',
                      borderRadius: '12px',
                      border: selected ? '1.5px solid var(--gold)' : '1px solid var(--line)',
                      background: selected ? 'var(--gold-soft)' : 'var(--bg)',
                      color: 'var(--ink)',
                      fontSize: '12px',
                      fontWeight: selected ? 700 : 500,
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{fontSize: '18px', lineHeight: 1}}>{MOOD_EMOJI[mood]}</span>
                    <span>{mood}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {pushOptInCard}
        </div>

        <div className="fixed">
          <button type="button" className="btn gold" onClick={completeTodayNote}>
            Done for today
          </button>
          <button
            type="button"
            className="btn line"
            onClick={() => showToast('Note saved for today.')}
          >
            Share today’s note
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <OverlayTopBar title="Today’s note" />
      <div className="sec" style={{marginTop: '30px', textAlign: 'center'}}>
        <svg className="okc" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="29" />
          <path d="M19 33l9 9 17-19" />
        </svg>
        <h1 className="big" style={{fontSize: '26px'}}>
          {currentStreak} day streak
        </h1>
        <p className="cs">
          {savedMood ? `Checked in as ${savedMood}. ` : ''}See you tomorrow at 8:00 AM, {displayName}.
        </p>
        <div style={{margin: '0 auto', width: '100%', maxWidth: '430px'}}>
          <WeekRow todayDone weekDots={weekDots} />
        </div>

        <div className="card" style={{textAlign: 'left'}}>
          <div className="rwd">
            <span className="gift">🎁</span>
            <div style={{flex: 1}}>
              <div className="ct" style={{fontSize: '14.5px'}}>
                {timingUnlocked
                  ? 'Free Timing Check unlocked!'
                  : `${daysLeft} more ${daysLeft === 1 ? 'day' : 'days'} to a free Timing Check`}
              </div>
              <div className="prog gd" style={{marginTop: '6px'}}>
                <i style={{width: `${(progressCount / 7) * 100}%`}} />
              </div>
            </div>
            {timingUnlocked && (
              <button
                type="button"
                className="chip ok"
                style={{cursor: 'pointer'}}
                onClick={() => openOverlay('report:timing')}
              >
                Open
              </button>
            )}
          </div>
        </div>

        <div className="card" style={{textAlign: 'left'}}>
          <div className="lbl2">Tomorrow, 8:00 AM</div>
          <div className="cs" style={{color: 'var(--ink)'}}>
            A fresh note will wait for you here every morning in IST.
          </div>
        </div>

        {pushOptInCard}
      </div>

      <div className="fixed">
        <button type="button" className="btn" onClick={closeTodayNote}>
          Back to home
        </button>
      </div>
    </>
  );
};
