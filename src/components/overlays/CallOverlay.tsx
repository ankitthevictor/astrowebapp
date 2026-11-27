import React, {useEffect, useState} from 'react';
import {api} from '../../lib/api';
import {useAppStore} from '../../store/useAppStore';
import type {CallApiResponse} from '../../types/divtara';
import {Icon} from '../SvgSprites';

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export const CallOverlay: React.FC = () => {
  const {state, completeCall, showToast} = useAppStore();
  const [data, setData] = useState<CallApiResponse | null>(null);
  const [seconds, setSeconds] = useState(522);

  useEffect(() => {
    let active = true;
    api
      .getCall(state.sit)
      .then((res) => {
        if (active) {
          setData(res);
          setSeconds(res.initialSeconds);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit]);

  useEffect(() => {
    const maxSec = data?.totalSeconds ?? 1200;
    const startSec = data?.initialSeconds ?? 522;
    const id = window.setInterval(() => {
      setSeconds((prev) => (prev >= maxSec ? startSec : prev + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [data?.initialSeconds, data?.totalSeconds]);

  return (
    <div className="call" style={{minHeight: '100%'}}>
      <div className="ovtop" style={{paddingTop: '52px'}}>
        <span />
        <span className="chip g">Live</span>
        <span />
      </div>

      <div className="pulse">{data?.guideInitials ?? 'TR'}</div>

      <div style={{textAlign: 'center'}}>
        <div className="big" style={{color: '#fff'}}>
          {data?.guideName ?? 'Tvisha R.'}
        </div>
        <div className="cs" style={{color: '#C9CCE8'}}>
          {formatSeconds(seconds)} of 20:00
        </div>
      </div>

      <div style={{margin: '22px 16px 0'}} className="card">
        <div className="lbl2">Your plan, on screen</div>
        <p className="cs" style={{color: 'var(--ink)'}}>
          {data?.planNote ?? ''}
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          gap: '10px',
          margin: '28px 22px',
        }}
      >
        <div>
          <button
            type="button"
            className="cbtn"
            aria-label="Mute"
            onClick={() => showToast('Muted')}
          >
            <Icon name="mic" />
          </button>
          <div className="cl">Mute</div>
        </div>
        <div>
          <button
            type="button"
            className="cbtn"
            aria-label="Speaker"
            onClick={() => showToast('Speaker on')}
          >
            <Icon name="spk" />
          </button>
          <div className="cl">Speaker</div>
        </div>
        <div>
          <button
            type="button"
            className="cbtn end"
            aria-label="End call"
            onClick={completeCall}
          >
            <Icon name="phone" />
          </button>
          <div className="cl">End</div>
        </div>
      </div>
    </div>
  );
};
