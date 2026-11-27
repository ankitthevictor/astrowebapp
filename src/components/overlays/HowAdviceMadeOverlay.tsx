import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import type {EngineApiResponse} from '../../types/divtara';
import {OverlayTopBar} from './OverlayTopBar';

export const HowAdviceMadeOverlay: React.FC = () => {
  const [data, setData] = useState<EngineApiResponse | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getEngine()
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
      <OverlayTopBar title="How your advice is made" />
      {data && (
        <div className="sec" style={{paddingBottom: '28px'}}>
          <p className="cs" style={{margin: '0 4px'}}>
            {data.intro}
          </p>

          {data.layers.map((layer, idx) => (
            <React.Fragment key={layer.number}>
              <div className="card ly">
                <span className="n">{layer.number}</span>
                <div>
                  <b>{layer.title}</b>
                  <p>{layer.body}</p>
                </div>
              </div>
              {idx < data.layers.length - 1 && <div className="cn" />}
            </React.Fragment>
          ))}

          <div className="card">
            <div className="ct" style={{fontSize: '14.5px'}}>
              Guardrails
            </div>
            <div className="chips" style={{marginTop: '8px'}}>
              {data.guardrails.map((item) => (
                <span
                  key={item.label}
                  className={`chip${item.highlight ? ' g' : ''}`}
                >
                  {item.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
