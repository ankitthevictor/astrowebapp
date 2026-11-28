import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {BirthChartApiResponse} from '../../types/divtara';
import {OverlayTopBar} from './OverlayTopBar';

function angleFromLongitude(longitude: number, ascendant: number): number {
  return (((longitude - ascendant) % 360) + 360) % 360;
}

function polarPoint(angleDeg: number, radius: number, cx = 170, cy = 170): [number, number] {
  const rad = (angleDeg * Math.PI) / 180;
  return [cx - radius * Math.cos(rad), cy + radius * Math.sin(rad)];
}

export const BirthChartOverlay: React.FC = () => {
  const {state} = useAppStore();
  const [fallbackData, setFallbackData] = useState<BirthChartApiResponse | null>(null);

  useEffect(() => {
    if (state.chart?.wheel) return;
    let active = true;
    api
      .getChart()
      .then((res) => {
        if (active) setFallbackData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.chart?.wheel]);

  const data = state.chart?.wheel ?? fallbackData;
  const isTimeExact = state.chart ? state.chart.input.timeConfidence === 'exact' : true;

  return (
    <>
      <OverlayTopBar title="Your birth chart" />
      {data && (
        <div className="sec" style={{paddingBottom: '28px'}}>
          <div className="card ink" style={{padding: '10px'}}>
            <svg
              viewBox="0 0 340 340"
              style={{width: '100%', display: 'block'}}
              role="img"
              aria-label="Birth chart"
            >
              <circle cx="170" cy="170" r="160" fill="none" stroke="rgba(244,201,184,.5)" />
              <circle cx="170" cy="170" r="124" fill="none" stroke="rgba(244,201,184,.3)" />
              <circle cx="170" cy="170" r="88" fill="none" stroke="rgba(255,255,255,.1)" />

              {data.signs.map((sign, i) => {
                const a0 = angleFromLongitude(i * 30, data.ascendant);
                const [x0, y0] = polarPoint(a0, 124);
                const [x1, y1] = polarPoint(a0, 160);
                const [xm, ym] = polarPoint(a0 + 15, 142);
                const isRising = i === data.risingIndex && isTimeExact;
                return (
                  <g key={sign}>
                    <line
                      x1={x0}
                      y1={y0}
                      x2={x1}
                      y2={y1}
                      stroke="rgba(244,201,184,.4)"
                    />
                    <text
                      x={xm}
                      y={ym + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fill={isRising ? '#F2A93B' : '#C9CCE8'}
                      fontFamily="Inter"
                      fontWeight={isRising ? 700 : 400}
                    >
                      {sign}
                    </text>
                  </g>
                );
              })}

              <line
                x1="10"
                y1="170"
                x2="170"
                y2="170"
                stroke="#F2A93B"
                strokeDasharray="3 3"
                opacity={isTimeExact ? 1 : 0.45}
              />
              <text
                x="14"
                y="162"
                fontSize="10"
                fill="#F2A93B"
                fontFamily="Inter"
                fontWeight="700"
                opacity={isTimeExact ? 1 : 0.7}
              >
                {isTimeExact ? 'Rising' : 'Rising (est.)'}
              </text>

              {data.planets.map((planet) => {
                const [px, py] = polarPoint(
                  angleFromLongitude(planet.longitude, data.ascendant),
                  planet.radius
                );
                return (
                  <g key={planet.code}>
                    <circle
                      cx={px}
                      cy={py}
                      r="9"
                      fill="#14163f"
                      stroke={planet.color}
                      strokeWidth="1.6"
                    />
                    <text
                      x={px}
                      y={py + 3.5}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill={planet.color}
                      fontFamily="Inter"
                    >
                      {planet.code}
                    </text>
                  </g>
                );
              })}

              <use
                href="#logo"
                x="148"
                y="148"
                width="44"
                height="44"
                style={{color: '#FBF5E6'}}
              />
            </svg>
          </div>

          {data.highlights.map((item) => (
            <div className="card" key={item.title} style={{padding: '12px 16px'}}>
              <div className="ct" style={{fontSize: '15px'}}>
                {item.title}
              </div>
              <div className="cs" style={{margin: 0}}>
                {item.subtitle}
              </div>
            </div>
          ))}

          <p className="cs" style={{fontSize: '12px', textAlign: 'center'}}>
            {data.footnote}
          </p>
        </div>
      )}
    </>
  );
};
