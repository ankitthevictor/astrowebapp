import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {ServicesApiResponse} from '../../types/divtara';
import {PWAInstallButton} from '../PWAInstallButton';
import {Icon} from '../SvgSprites';

export const ServicesTab: React.FC = () => {
  const {
    state,
    currentStreak,
    openTodayNote,
    openOverlay,
    setTab,
    openPay,
    showToast,
  } = useAppStore();
  const [data, setData] = useState<ServicesApiResponse | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getServices()
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <div className="pgt">
        <h1>Services</h1>
        <p>Everything in one place</p>
      </div>

      {data && (
        <>
          <div className="h2">Free for you</div>
          <div className="sec" style={{marginTop: '6px'}}>
            <div className="card lst fitwide">
              <button type="button" className="li" onClick={openTodayNote}>
                <span
                  className="ib"
                  style={{background: 'var(--gold-soft)', color: 'var(--gold-ink)'}}
                >
                  <Icon name="flame" />
                </span>
                <span>
                  <b>Daily note</b>
                  <span className="d">A new one every morning</span>
                </span>
                <span className="chip ok">Free</span>
              </button>

              <button type="button" className="li" onClick={() => openOverlay('chart')}>
                <span className="ib">
                  <Icon name="chart" />
                </span>
                <span>
                  <b>Your birth chart</b>
                  <span className="d">Plain-language guide</span>
                </span>
                <span className="chip ok">Free</span>
              </button>

              <button
                type="button"
                className="li"
                onClick={() => {
                  const unlocked = Boolean(
                    state.dailyStatus?.timingCheckUnlocked || currentStreak >= 7
                  );
                  if (unlocked) {
                    openOverlay('report:timing');
                  } else {
                    showToast('A 7-day streak unlocks a free Timing Check');
                  }
                }}
              >
                <span className="ib">
                  <Icon name="bell" />
                </span>
                <span>
                  <b>Streak reward</b>
                  <span className="d">
                    {state.dailyStatus?.timingCheckUnlocked || currentStreak >= 7
                      ? 'Unlocked: tap to view your free Timing Check'
                      : 'Day 7: a free Timing Check'}
                  </span>
                </span>
                {state.dailyStatus?.timingCheckUnlocked || currentStreak >= 7 ? (
                  <span className="chip ok">Unlocked</span>
                ) : (
                  <span className="chip g">{Math.min(7, currentStreak)}/7</span>
                )}
              </button>
            </div>
          </div>

          <div className="h2">Talk to someone</div>
          <div className="sec" style={{marginTop: '6px'}}>
            <div className="card lst fitwide">
              <button type="button" className="li" onClick={() => setTab('guide')}>
                <span className="ib">
                  <Icon name="guide" />
                </span>
                <span>
                  <b>Call with a guide</b>
                  <span className="d">20 minutes, voice call</span>
                </span>
                <span className="pr">₹499</span>
              </button>

              <button
                type="button"
                className="li"
                onClick={() => {
                  if (state.member) {
                    showToast('You are already in Guide Circle');
                  } else {
                    openPay('circle');
                  }
                }}
              >
                <span className="ib">
                  <Icon name="people" />
                </span>
                <span>
                  <b>Guide Circle</b>
                  <span className="d">Your own guide, every month</span>
                </span>
                <span className="pr">
                  ₹699
                  <br />
                  <span className="d" style={{fontWeight: 400}}>
                    per month
                  </span>
                </span>
              </button>

              <button type="button" className="li" onClick={() => openOverlay('session')}>
                <span className="ib">
                  <Icon name="scale" />
                </span>
                <span>
                  <b>Decision Session</b>
                  <span className="d">One hour, two experts</span>
                </span>
                <span className="pr">₹2,500</span>
              </button>
            </div>
          </div>

          <div className="h2">Reports</div>
          <div className="sec" style={{marginTop: '6px'}}>
            <div className="card lst fitwide">
              {data.reports.map((report) => {
                const unlockedByStreak =
                  report.key === 'timing' &&
                  Boolean(state.dailyStatus?.timingCheckUnlocked || currentStreak >= 7);
                return (
                  <button
                    key={report.key}
                    type="button"
                    className="li"
                    onClick={() => openOverlay(`report:${report.key}`)}
                  >
                    <span className="ib">
                      <Icon name={report.icon} />
                    </span>
                    <span>
                      <b>{report.title}</b>
                      <span className="d">{report.desc}</span>
                    </span>
                    <span className="pr">
                      {state.owned[report.key] || unlockedByStreak ? (
                        <span className="chip ok">{unlockedByStreak ? 'Unlocked' : 'Added'}</span>
                      ) : (
                        report.price
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h2">Retreats</div>
          <div className="sec" style={{marginTop: '6px'}}>
            <div className="card lst fitwide">
              <button type="button" className="li" onClick={() => openOverlay('retreat')}>
                <span
                  className="ib"
                  style={{background: '#F6E3D6', color: '#C2653F'}}
                >
                  <Icon name="leaf" />
                </span>
                <span>
                  <b>{data.retreat.title}</b>
                  <span className="d">{data.retreat.desc}</span>
                </span>
                <span className="pr">{data.retreat.price}</span>
              </button>
            </div>
          </div>

          <div className="sec">
            <PWAInstallButton variant="card" />
            <button
              type="button"
              className="lnk"
              style={{justifySelf: 'center'}}
              onClick={() => openOverlay('engine')}
            >
              How your advice is made
            </button>
          </div>
        </>
      )}
    </>
  );
};
