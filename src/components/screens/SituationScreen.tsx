import React from 'react';
import {useAppStore} from '../../store/useAppStore';
import type {SituationOption} from '../../types/divtara';
import {Icon} from '../SvgSprites';

const FALLBACK_SITUATIONS: SituationOption[] = [
  {key: 'career', label: 'Career', icon: 'briefcase'},
  {key: 'love', label: 'Relationships', icon: 'heart'},
  {key: 'money', label: 'Money', icon: 'coin'},
  {key: 'family', label: 'Family', icon: 'house'},
  {key: 'decision', label: 'A big decision', icon: 'fork'},
  {key: 'stuck', label: 'Feeling stuck', icon: 'pause'},
];

export const SituationScreen: React.FC = () => {
  const {state, setSituation, goScreen} = useAppStore();
  const displayName = state.name.trim() || 'Friend';
  const situations = state.onboarding?.situations ?? FALLBACK_SITUATIONS;

  return (
    <div className="flow flow-step">
      <div className="flow-inner">
        <div className="sth">
          <div className="stp">
            <i className="d" />
            <i className="d" />
            <i />
          </div>
          <div className="stxt">Step 2 of 3</div>
        </div>

        <div className="flow-pad">
          <h1 className="big" style={{fontSize: '25px'}}>
            <span>{displayName}</span>, what brings you here?
          </h1>
          <p className="cs">Pick the one that matters most right now.</p>

          <div className="tiles">
            {situations.map((item) => (
              <button
                key={item.key}
                type="button"
                className="tile"
                aria-pressed={item.key === state.sit}
                onClick={() => setSituation(item.key)}
              >
                <Icon name={item.icon} />
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="fixed">
          <button type="button" className="btn" onClick={() => goScreen('context')}>
            Continue
          </button>
          <button
            type="button"
            className="back"
            style={{justifySelf: 'center'}}
            onClick={() => goScreen('about')}
          >
            Back
          </button>
        </div>
      </div>
    </div>
  );
};
