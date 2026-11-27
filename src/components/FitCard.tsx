import React, {useState} from 'react';
import {useAppStore} from '../store/useAppStore';

export const FitCard: React.FC<{checkLine: string}> = ({checkLine}) => {
  const {state, setFit} = useAppStore();
  const [feedback, setFeedback] = useState('');

  if (state.fit === 'yes') {
    return (
      <div className="card green">
        <div className="ct">Noted. Your guide will see that this fits.</div>
      </div>
    );
  }

  if (state.fit === 'sent') {
    return (
      <div className="card green">
        <div className="ct">Thank you. Tvisha will adjust your reading before it reaches you.</div>
      </div>
    );
  }

  if (state.fit === 'no') {
    return (
      <div className="card gold">
        <div className="ct">What is off?</div>
        <div className="fld" style={{marginTop: '8px'}}>
          <input
            className="inp"
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="A few words"
          />
        </div>
        <button
          type="button"
          className="btn"
          style={{marginTop: '10px'}}
          onClick={() => setFit('sent')}
        >
          Send to my guide
        </button>
      </div>
    );
  }

  return (
    <div className="card gold">
      <div className="lbl2">Does this fit your life?</div>
      <p className="cs" style={{color: 'var(--ink)', marginTop: '6px'}}>
        {checkLine}
      </p>
      <div className="two" style={{marginTop: '12px'}}>
        <button
          type="button"
          className="btn gold"
          style={{padding: '12px', minHeight: '44px'}}
          onClick={() => setFit('yes')}
        >
          Yes, it fits
        </button>
        <button
          type="button"
          className="btn line"
          style={{padding: '12px', minHeight: '44px'}}
          onClick={() => setFit('no')}
        >
          Not quite
        </button>
      </div>
    </div>
  );
};
