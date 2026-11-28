import React from 'react';
import type {WeekDayDot} from '../types/divtara';
import {Icon} from './SvgSprites';

const FALLBACK_DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const WeekRow: React.FC<{todayDone: boolean; weekDots?: WeekDayDot[] | null}> = ({
  todayDone,
  weekDots,
}) => {
  if (weekDots && weekDots.length === 7) {
    return (
      <div className="wk">
        {weekDots.map((dot) => {
          const isOpened = dot.opened || (dot.isToday && todayDone);
          const cls = isOpened ? (dot.isToday ? 'd tn' : 'd') : dot.isToday ? 't' : '';
          return (
            <div key={dot.dateIst}>
              <i className={cls} aria-label={`${dot.dateIst} ${isOpened ? 'opened' : 'not opened'}`}>
                {isOpened ? <Icon name="check" /> : null}
              </i>
              {dot.label}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="wk">
      {FALLBACK_DAYS.map((day, idx) => {
        const cls = idx === 0 ? (todayDone ? 'd tn' : 't') : '';
        return (
          <div key={`${day}-${idx}`}>
            <i className={cls}>{cls.includes('d') ? <Icon name="check" /> : null}</i>
            {day}
          </div>
        );
      })}
    </div>
  );
};
