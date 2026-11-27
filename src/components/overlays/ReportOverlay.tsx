import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {ReportApiResponse, ReportKey} from '../../types/divtara';
import {OverlayTopBar} from './OverlayTopBar';

export const ReportOverlay: React.FC<{reportKey: ReportKey}> = ({reportKey}) => {
  const {state, openPay} = useAppStore();
  const [data, setData] = useState<ReportApiResponse | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setSelectedMonth(null);
    setSelectedDay(null);
    api
      .getReport(reportKey)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [reportKey]);

  const owned = !!state.owned[reportKey];

  const getDayLine = () => {
    if (!data?.timingData || selectedDay === null) {
      return 'Tap a day.';
    }
    if (data.timingData.goodDays.includes(selectedDay)) {
      return `Dec ${selectedDay}: a good day for this. Go ahead.`;
    }
    if (data.timingData.prepareDays.includes(selectedDay)) {
      return `Dec ${selectedDay}: prepare first, decide a day later.`;
    }
    return `Dec ${selectedDay}: neutral. Nothing in the way.`;
  };

  return (
    <>
      <OverlayTopBar title={data?.title ?? 'Report'} />
      {data && (
        <>
          <div className="sec">
            <div className="card">
              <div className="ct" style={{fontSize: '18px'}}>
                {data.title}
              </div>
              <div className="cs">{data.description}</div>
              <div className="chips" style={{marginTop: '8px'}}>
                {data.badges.map((badge, idx) => (
                  <span key={badge} className={`chip${idx === 0 ? ' g' : ''}`}>
                    {badge}
                  </span>
                ))}
              </div>
            </div>

            {data.yearData && (
              <div className="card">
                <div className="ct">{data.yearData.rangeLabel}</div>
                <div className="ribbon">
                  {data.yearData.months.map((m, idx) => (
                    <button
                      key={m.code}
                      type="button"
                      style={{height: `${m.height}%`, background: m.color}}
                      aria-label={m.code}
                      aria-pressed={selectedMonth === idx}
                      onClick={() => setSelectedMonth(idx)}
                    />
                  ))}
                </div>
                <div className="mlab">
                  {data.yearData.months.map((m) => (
                    <span key={`${m.code}-l`}>{m.letter}</span>
                  ))}
                </div>
                <p className="cs" style={{minHeight: '40px', color: 'var(--ink)'}}>
                  {selectedMonth !== null
                    ? `${data.yearData.months[selectedMonth].code} · ${data.yearData.months[selectedMonth].note}`
                    : 'Tap a month to see what to do.'}
                </p>
                <div className="legend">
                  <span>
                    <i style={{background: '#CDD0EA'}} />
                    Reflect
                  </span>
                  <span>
                    <i style={{background: '#F4C9B8'}} />
                    Build
                  </span>
                  <span>
                    <i style={{background: '#F2A93B'}} />
                    Commit
                  </span>
                  <span>
                    <i style={{background: '#1C1F4D'}} />
                    Move
                  </span>
                </div>
              </div>
            )}

            {data.matchData && (
              <div className="card">
                <div style={{height: '130px', position: 'relative'}}>
                  <div
                    style={{
                      position: 'absolute',
                      left: 'calc(50% - 88px)',
                      top: '10px',
                      width: '110px',
                      height: '110px',
                      borderRadius: '50%',
                      background: 'rgba(232,165,138,.7)',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      left: 'calc(50% - 22px)',
                      top: '10px',
                      width: '110px',
                      height: '110px',
                      borderRadius: '50%',
                      background: 'rgba(242,169,59,.65)',
                      mixBlendMode: 'multiply',
                    }}
                  />
                </div>
                <div className="ct">{data.matchData.headline}</div>
                <p className="cs">{data.matchData.subtitle}</p>
              </div>
            )}

            {data.timingData && (
              <div className="card">
                <div className="ct">{data.timingData.monthLabel}</div>
                <div className="cal">
                  {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, idx) => (
                    <span key={`${d}-${idx}`}>{d}</span>
                  ))}
                  {Array.from({length: data.timingData.startOffset}).map((_, idx) => (
                    <button key={`blank-${idx}`} type="button" disabled />
                  ))}
                  {Array.from({length: data.timingData.daysInMonth}, (_, i) => i + 1).map(
                    (day) => {
                      const cls = data.timingData!.goodDays.includes(day)
                        ? 'g'
                        : data.timingData!.prepareDays.includes(day)
                          ? 'p'
                          : '';
                      return (
                        <button
                          key={day}
                          type="button"
                          className={cls}
                          aria-pressed={selectedDay === day}
                          onClick={() => setSelectedDay(day)}
                        >
                          {day}
                        </button>
                      );
                    }
                  )}
                </div>
                <p className="cs" style={{minHeight: '40px', color: 'var(--ink)'}}>
                  {getDayLine()}
                </p>
                <div className="legend">
                  <span>
                    <i style={{background: '#E3F4EA'}} />
                    Good day
                  </span>
                  <span>
                    <i style={{background: '#FEF3DD'}} />
                    Prepare first
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="fixed">
            {owned ? (
              <button type="button" className="btn" disabled>
                Added to your plan
              </button>
            ) : (
              <button
                type="button"
                className="btn gold"
                onClick={() => openPay(reportKey)}
              >
                Add to my plan · {data.price}
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
};
