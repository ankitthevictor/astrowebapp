import React, {useEffect, useState} from 'react';
import {useAppStore} from '../../store/useAppStore';
import {Icon} from '../SvgSprites';

const FALLBACK_STEPS = [
  'Reading your birth chart',
  'Matching it to your situation',
  'Writing your summary',
];

export const PreparingScreen: React.FC = () => {
  const {state, goScreen, setTab} = useAppStore();
  const [completedCount, setCompletedCount] = useState(0);
  const steps = state.onboarding?.preparingSteps ?? FALLBACK_STEPS;
  const displayName = state.name.trim() || 'Friend';

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setCompletedCount(1), 500),
      window.setTimeout(() => setCompletedCount(2), 1300),
      window.setTimeout(() => setCompletedCount(3), 2100),
      window.setTimeout(() => {
        setTab('home');
        goScreen('app');
      }, 3000),
    ];
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [goScreen, setTab]);

  return (
    <div className="flow flow-step flow-prep">
      <div className="flow-prep-inner">
        <div className="spin" style={{width: '56px', height: '56px'}} />
        <h1 className="big" style={{marginTop: '6px'}}>
          Preparing your summary
        </h1>
        <p className="cs">A moment, {displayName}.</p>
        <div style={{marginTop: '26px', textAlign: 'left'}}>
          {steps.map((label, idx) => (
            <div
              key={label}
              className={`vp prep-step${completedCount > idx ? ' done' : ''}`}
            >
              <span className="ib" style={{width: '36px', height: '36px'}}>
                <Icon name="check" />
              </span>
              <div>
                <b style={{fontSize: '14.5px'}}>{label}</b>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
