import React from 'react';
import {BRAND_NAME} from '../../config/brand';
import {useAppStore} from '../store/useAppStore';
import type {TabId} from '../types/divtara';
import {PWAInstallButton} from './PWAInstallButton';
import {Icon, LogoSvg} from './SvgSprites';

const TABS: [TabId, string, string][] = [
  ['home', 'Home', 'home'],
  ['ask', 'Ask', 'ask'],
  ['plan', 'My Plan', 'plan'],
  ['guide', 'Guide', 'guide'],
  ['more', 'Services', 'more'],
];

export const Sidebar: React.FC = () => {
  const {state, initials, currentStreak, setTab, openTodayNote, openOverlay} = useAppStore();

  if (state.screen !== 'app') {
    return <aside className="side" aria-label="Main" />;
  }

  return (
    <aside className="side" aria-label="Main">
      <div className="brand">
        <LogoSvg />
        <div>
          <b>{BRAND_NAME}</b>
          <span>Guidance, not guesswork</span>
        </div>
      </div>

      {TABS.map(([id, label, icon]) => (
        <button
          key={id}
          type="button"
          className="nv"
          aria-current={state.tab === id ? 'true' : undefined}
          onClick={() => setTab(id)}
        >
          <Icon name={icon} />
          {label}
        </button>
      ))}

      <div className="sp" />

      <PWAInstallButton variant="sidebar" />

      <button type="button" className="streak" onClick={openTodayNote}>
        <span>{state.today.done ? 'Today done' : 'Open today’s note'}</span>
        <span className="flame" style={{background: 'transparent', color: '#FFD9A0'}}>
          <svg aria-hidden="true">
            <use href="#i-flame" />
          </svg>
          {currentStreak}
        </span>
      </button>

      <button type="button" className="me" onClick={() => openOverlay('profile')}>
        <span className="av">{initials}</span>
        <span>
          <b>{state.name}</b>
          <span>My profile</span>
        </span>
      </button>
    </aside>
  );
};
