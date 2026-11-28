import React from 'react';
import {useAppStore} from '../store/useAppStore';
import type {DailyNotePayload} from '../types/divtara';
import {Icon} from './SvgSprites';
import {WeekRow} from './WeekRow';

export const TodayCard: React.FC<{daily: DailyNotePayload}> = ({daily}) => {
  const {state, currentStreak, openTodayNote, openOverlay} = useAppStore();
  const dailyStatus = state.dailyStatus;
  const todayNote = dailyStatus?.todayNote ?? null;
  const todayDone = Boolean(todayNote?.readAt || state.today.done);
  const weekDots = dailyStatus?.weekDots ?? null;
  const dateLabel = dailyStatus?.todayDateLabel || daily.dateLabel;
  const timingUnlocked = Boolean(dailyStatus?.timingCheckUnlocked || currentStreak >= 7);
  const progressCount = Math.min(7, currentStreak);

  const flame = (
    <span className="flame">
      <svg aria-hidden="true">
        <use href="#i-flame" />
      </svg>
      {currentStreak} {currentStreak === 1 ? 'day' : 'day'} streak
    </span>
  );

  if (!todayDone) {
    return (
      <div className="card ink">
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
          <span className="chip g">{dateLabel} · Today</span>
          {flame}
        </div>
        <div className="big" style={{color: '#fff', marginTop: '12px'}}>
          Your note for today is ready
        </div>
        <div className="cs">Takes 30 seconds. Free, every day.</div>
        <WeekRow todayDone={false} weekDots={weekDots} />
        <button
          type="button"
          className="btn gold"
          style={{marginTop: '14px'}}
          onClick={openTodayNote}
        >
          Open today’s note
        </button>
      </div>
    );
  }

  return (
    <div className="card green">
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <span className="chip ok">
          <Icon name="check" />
          Today done
        </span>
        {flame}
      </div>
      <div className="big" style={{marginTop: '12px'}}>
        {todayNote?.title || daily.line}
      </div>
      <div className="cs" style={{color: 'var(--ink)'}}>
        {todayNote?.action ? (
          <>
            Today’s step: <b>{todayNote.action}</b>
          </>
        ) : (
          <>
            Good hour: <b>{daily.hour}</b>
          </>
        )}
      </div>
      <WeekRow todayDone weekDots={weekDots} />
      <div className="rwd" style={{marginTop: '12px'}}>
        <span className="gift">🎁</span>
        <div style={{flex: 1}}>
          <div className="ct" style={{fontSize: '14px'}}>
            {timingUnlocked ? 'Free Timing Check unlocked' : daily.rewardTitle}
          </div>
          <div className="prog gd" style={{marginTop: '6px'}}>
            <i style={{width: `${(progressCount / 7) * 100}%`}} />
          </div>
        </div>
        {timingUnlocked ? (
          <button
            type="button"
            className="chip ok"
            style={{cursor: 'pointer'}}
            onClick={() => openOverlay('report:timing')}
          >
            Open
          </button>
        ) : (
          <span className="cs" style={{margin: 0, fontWeight: 700}}>
            {progressCount}/7
          </span>
        )}
      </div>
      <button type="button" className="lnk" onClick={openTodayNote}>
        See today’s note again
      </button>
    </div>
  );
};
