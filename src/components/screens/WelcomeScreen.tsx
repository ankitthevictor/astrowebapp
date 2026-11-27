import React from 'react';
import {BRAND_NAME} from '../../../config/brand';
import {useAppStore} from '../../store/useAppStore';
import {Icon, LogoSvg} from '../SvgSprites';

export const WelcomeScreen: React.FC = () => {
  const {state, goScreen} = useAppStore();
  const data = state.onboarding;

  const brandName = data?.brand.name ?? BRAND_NAME;
  const tagline = data?.brand.tagline ?? 'Guidance, not guesswork';
  const headline = data?.brand.headline ?? 'Clear guidance for your next step.';
  const subtitle =
    data?.brand.subtitle ??
    'Astrology, expert-designed plans and a real guide, in one place.';
  const valueProps = data?.valueProps ?? [
    {icon: 'user', title: 'Tell us about you', subtitle: 'Takes 2 minutes'},
    {
      icon: 'plan',
      title: 'Get a clear plan',
      subtitle: 'Practical steps and the best timing',
    },
    {icon: 'guide', title: 'Talk to a real guide', subtitle: 'Whenever you want to'},
  ];

  return (
    <div className="flow flow-welcome">
      <div className="wl">
        <div className="lg">
          <LogoSvg />
          <div>
            <b>{brandName}</b>
            <span>{tagline}</span>
          </div>
        </div>
        <h1>{headline}</h1>
        <p>{subtitle}</p>
      </div>

      <div className="wl-body">
        <div className="wl-vps">
          {valueProps.map((vp) => (
            <div className="vp" key={vp.title}>
              <span className="ib">
                <Icon name={vp.icon} />
              </span>
              <div>
                <b>{vp.title}</b>
                <span>{vp.subtitle}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="fixed" style={{marginTop: '6px'}}>
          <button
            type="button"
            className="btn gold"
            onClick={() => {
              if (!state.uid) {
                goScreen('phone');
              } else if (!state.hasConsent) {
                goScreen('consent');
              } else if (!state.onboardingCompleted) {
                goScreen('about');
              } else {
                goScreen('app');
              }
            }}
          >
            Get started
            <small>Free · private</small>
          </button>
        </div>
      </div>
    </div>
  );
};
