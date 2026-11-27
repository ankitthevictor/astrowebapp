import React from 'react';
import {useAppStore} from '../../store/useAppStore';
import type {PayItemKey} from '../../types/divtara';
import {Icon} from '../SvgSprites';

const FALLBACK_CATALOG: Record<PayItemKey, {label: string; amount: number}> = {
  plan: {label: 'Clarity Pack', amount: 199},
  guide: {label: 'Call with Tvisha', amount: 499},
  year: {label: 'Year Map', amount: 999},
  match: {label: 'Two-chart Match', amount: 599},
  timing: {label: 'Timing Check', amount: 299},
  circle: {label: 'Guide Circle, first month', amount: 699},
  session: {label: 'Decision Session', amount: 2500},
  asks: {label: '5 more questions', amount: 99},
};

const METHODS = ['UPI (GPay, PhonePe, Paytm)', 'Card', 'Net banking'];

export const PaymentSheet: React.FC = () => {
  const {state, cancelPay, setPayMethod, confirmPay} = useAppStore();
  const pay = state.pay;

  const catalog = state.paymentCatalog ?? FALLBACK_CATALOG;
  const itemInfo = pay ? catalog[pay.item] ?? FALLBACK_CATALOG[pay.item] : null;

  return (
    <div
      className={`sheetw${pay ? ' on' : ''}`}
      onClick={() => {
        if (pay?.stage === 'pick') cancelPay();
      }}
    >
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        {pay && itemInfo && (
          <>
            <div className="grab" />

            {pay.stage === 'wait' && (
              <>
                <div className="spin" />
                <div style={{textAlign: 'center', fontWeight: 600, paddingBottom: '24px'}}>
                  Processing payment…
                </div>
              </>
            )}

            {pay.stage === 'done' && (
              <>
                <svg className="okc" viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="29" />
                  <path d="M19 33l9 9 17-19" />
                </svg>
                <div style={{textAlign: 'center', fontWeight: 700, fontSize: '18px'}}>
                  Payment successful
                </div>
                <div
                  className="cs"
                  style={{textAlign: 'center', paddingBottom: '18px'}}
                >
                  {itemInfo.label} · ₹{itemInfo.amount.toLocaleString('en-IN')}
                </div>
              </>
            )}

            {pay.stage === 'pick' && (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <b style={{fontSize: '17px'}}>Confirm payment</b>
                  <button
                    type="button"
                    aria-label="Close"
                    style={{padding: '6px'}}
                    onClick={cancelPay}
                  >
                    <Icon name="close" />
                  </button>
                </div>

                <div className="card" style={{marginTop: '12px', padding: '14px'}}>
                  <div style={{display: 'flex', justifyContent: 'space-between'}}>
                    <span style={{fontWeight: 600}}>{itemInfo.label}</span>
                    <b>₹{itemInfo.amount.toLocaleString('en-IN')}</b>
                  </div>
                </div>

                {METHODS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    className="meth"
                    aria-pressed={pay.method === idx}
                    onClick={() => setPayMethod(idx)}
                  >
                    {label}
                    <span className="rad" />
                  </button>
                ))}

                <button
                  type="button"
                  className="btn gold"
                  style={{marginTop: '14px'}}
                  onClick={confirmPay}
                >
                  Pay ₹{itemInfo.amount.toLocaleString('en-IN')}
                </button>
                <p
                  className="cs"
                  style={{textAlign: 'center', fontSize: '12px', marginTop: '8px'}}
                >
                  Secure payment.
                </p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};
