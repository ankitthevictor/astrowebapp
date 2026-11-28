import React, {useEffect, useRef, useState} from 'react';
import {useAppStore} from '../../store/useAppStore';
import {Icon} from '../SvgSprites';

const FALLBACK_STEPS = [
  'Reading your birth chart',
  'Matching it to your situation',
  'Writing your summary',
];

export const PreparingScreen: React.FC = () => {
  const {state, goScreen, setTab, generateUserSummary} = useAppStore();
  const [completedCount, setCompletedCount] = useState(0);
  const startedRef = useRef(false);
  const steps = state.onboarding?.preparingSteps ?? FALLBACK_STEPS;
  const displayName = state.name.trim() || 'Friend';

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    let active = true;
    const timers: number[] = [];

    // Step 1 ticks while the server computes chartFacts
    timers.push(
      window.setTimeout(() => {
        if (active) setCompletedCount((c) => Math.max(c, 1));
      }, 450)
    );
    // Step 2 ticks while Gemini matches chartFacts to the user's situation and context
    timers.push(
      window.setTimeout(() => {
        if (active) setCompletedCount((c) => Math.max(c, 2));
      }, 1200)
    );

    const minDisplayDelay = new Promise((resolve) => {
      timers.push(window.setTimeout(resolve, 1800));
    });

    // Run real chart engine -> Gemini pattern call -> validator -> summaries/{uid}
    Promise.all([generateUserSummary(true), minDisplayDelay])
      .catch(() => {})
      .finally(() => {
        if (!active) return;
        setCompletedCount(3);
        timers.push(
          window.setTimeout(() => {
            if (!active) return;
            setTab('home');
            goScreen('app');
          }, 550)
        );
      });

    return () => {
      active = false;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [generateUserSummary, goScreen, setTab]);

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
