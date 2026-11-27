import React from 'react';
import {Icon} from './SvgSprites';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const WeekRow: React.FC<{todayDone: boolean}> = ({todayDone}) => (
  <div className="wk">
    {DAYS.map((day, idx) => {
      const cls = idx < 2 ? 'd' : idx === 2 ? (todayDone ? 'd tn' : 't') : '';
      return (
        <div key={`${day}-${idx}`}>
          <i className={cls}>{cls.includes('d') ? <Icon name="check" /> : null}</i>
          {day}
        </div>
      );
    })}
  </div>
);
