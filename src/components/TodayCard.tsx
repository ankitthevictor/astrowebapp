import React from 'react';
import {useAppStore} from '../store/useAppStore';
import type {DailyNotePayload} from '../types/divtara';
import {Icon} from './SvgSprites';
import {WeekRow} from './WeekRow';

export const TodayCard: React.FC<{daily: DailyNotePayload}> = ({daily}) => {
  const {state, currentStreak, openTodayNote} = useAppStore();

  const flame = (
    <span className="flame">
      <svg aria-hidden="true">
        <use href="#i-flame" />
      </svg>
      {currentStreak} day streak
    </span>
  );

  if (!state.today.done) {
    return (
      <div className="card ink">
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
          <span className="chip g">{daily.dateLabel} · Today</span>
          {flame}
        </div>
        <div className="big" style={{color: '#fff', marginTop: '12px'}}>
          Your note for today is ready
        </div>
        <div className="cs">Takes 30 seconds. Free, every day.</div>
        <WeekRow todayDone={false} />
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
        {daily.line}
      </div>
      <div className="cs" style={{color: 'var(--ink)'}}>
        Good hour: <b>{daily.hour}</b>
      </div>
      <WeekRow todayDone />
      <div className="rwd" style={{marginTop: '12px'}}>
        <span className="gift">🎁</span>
        <div style={{flex: 1}}>
          <div className="ct" style={{fontSize: '14px'}}>
            {daily.rewardTitle}
          </div>
          <div className="prog gd" style={{marginTop: '6px'}}>
            <i style={{width: `${(currentStreak / 7) * 100}%`}} />
          </div>
        </div>
        <span className="cs" style={{margin: 0, fontWeight: 700}}>
          {currentStreak}/7
        </span>
      </div>
      <button type="button" className="lnk" onClick={openTodayNote}>
        See today’s note again
      </button>
    </div>
  );
};
