import React from 'react';
import {useAppStore} from '../store/useAppStore';
import type {TabId} from '../types/divtara';
import {Icon} from './SvgSprites';

const TABS: [TabId, string, string][] = [
  ['home', 'Home', 'home'],
  ['ask', 'Ask', 'ask'],
  ['plan', 'My Plan', 'plan'],
  ['guide', 'Guide', 'guide'],
  ['more', 'Services', 'more'],
];

export const BottomTabs: React.FC = () => {
  const {state, setTab} = useAppStore();

  if (state.screen !== 'app') {
    return null;
  }

  return (
    <nav className="tabs" aria-label="Main">
      {TABS.map(([id, label, icon]) => {
        const hasDot =
          (id === 'plan' && !state.paid) ||
          (id === 'guide' && state.paid && !state.booked && !state.member);
        return (
          <button
            key={id}
            type="button"
            aria-current={state.tab === id ? 'true' : undefined}
            onClick={() => setTab(id)}
          >
            <span
              className={hasDot ? 'dot' : ''}
              style={{position: 'relative', display: 'inline-block'}}
            >
              <Icon name={icon} />
            </span>
            {label}
          </button>
        );
      })}
    </nav>
  );
};
