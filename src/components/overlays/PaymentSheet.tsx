import React, {useState} from 'react';
import {useAppStore} from '../../store/useAppStore';
import type {ClarityProductKey, PayItemKey} from '../../types/divtara';
import {Icon} from '../SvgSprites';

const FALLBACK_CATALOG: Record<PayItemKey, {label: string; amount: number}> = {
  plan: {label: 'Clarity Pack', amount: 499},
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
  const {state, cancelPay, setPayMethod, confirmPay, unlockWithTestMode} = useAppStore();
  const pay = state.pay;

  const [selectedProduct, setSelectedProduct] = useState<ClarityProductKey>('clarity_pack');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const catalog = state.paymentCatalog ?? FALLBACK_CATALOG;
  const itemInfo = pay ? catalog[pay.item] ?? FALLBACK_CATALOG[pay.item] : null;
  const isClarityPackSheet = pay?.item === 'plan';
  const isGuideCallSheet = pay?.item === 'guide';
  const paymentsMode = state.paymentsConfig?.mode ?? 'test';

  const products = state.paymentsConfig?.products ?? {
    clarity_pack: {
      key: 'clarity_pack' as const,
      label: 'Clarity Pack',
      subtitle: 'Your 7-day plan, 3 options with trade-offs, reviewed by a human guide.',
      amount: 499,
      includesGuideCall: false,
    },
    clarity_pack_call: {
      key: 'clarity_pack_call' as const,
      label: 'Clarity Pack + Guide call',
      subtitle: 'Full Clarity Pack plus a 20-minute voice call with your guide.',
      amount: 999,
      includesGuideCall: true,
    },
    guide_call: {
      key: 'guide_call' as const,
      label: 'Guide Call (20 min)',
      subtitle: 'One-to-one voice call with a human Divtara guide.',
      amount: 499,
      includesGuideCall: true,
    },
  };

  const handleTestUnlock = async (productOverride?: ClarityProductKey) => {
    setUnlocking(true);
    setUnlockError(null);
    const res = await unlockWithTestMode(productOverride ?? selectedProduct);
    setUnlocking(false);
    if (!res.ok) {
      setUnlockError(res.error);
    }
  };

  return (
    <div
      className={`sheetw${pay ? ' on' : ''}`}
      onClick={() => {
        if (pay?.stage === 'pick' && !unlocking) {
          setUnlockError(null);
          cancelPay();
        }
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
                <div className="cs" style={{textAlign: 'center', paddingBottom: '18px'}}>
                  {itemInfo.label} · ₹{itemInfo.amount.toLocaleString('en-IN')}
                </div>
              </>
            )}

            {pay.stage === 'pick' && isClarityPackSheet && (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <b style={{fontSize: '17px'}}>Unlock your Clarity Pack</b>
                  <button
                    type="button"
                    aria-label="Close"
                    style={{padding: '6px'}}
                    disabled={unlocking}
                    onClick={() => {
                      setUnlockError(null);
                      cancelPay();
                    }}
                  >
                    <Icon name="close" />
                  </button>
                </div>

                <p className="cs" style={{marginTop: '6px', fontSize: '13px'}}>
                  Choose what fits you best. Every plan is reviewed by a human guide before it reaches you.
                </p>

                <div style={{display: 'grid', gap: '10px', marginTop: '12px'}}>
                  {(['clarity_pack', 'clarity_pack_call'] as ClarityProductKey[]).map((key) => {
                    const entry = products[key];
                    const active = selectedProduct === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        className="meth"
                        aria-pressed={active}
                        style={{
                          alignItems: 'flex-start',
                          textAlign: 'left',
                          gap: '12px',
                          padding: '14px',
                        }}
                        onClick={() => {
                          setSelectedProduct(key);
                          setUnlockError(null);
                        }}
                      >
                        <div style={{flex: 1}}>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'baseline',
                              gap: '8px',
                            }}
                          >
                            <b style={{fontSize: '14.5px'}}>{entry.label}</b>
                            <b style={{fontSize: '15px'}}>
                              ₹{entry.amount.toLocaleString('en-IN')}
                            </b>
                          </div>
                          <div
                            className="cs"
                            style={{margin: '4px 0 0', fontSize: '12.5px', lineHeight: 1.45}}
                          >
                            {entry.subtitle}
                          </div>
                        </div>
                        <span className="rad" style={{marginTop: '2px', flexShrink: 0}} />
                      </button>
                    );
                  })}
                </div>

                {unlockError && (
                  <p
                    role="alert"
                    style={{
                      marginTop: '10px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: '#FDF0EE',
                      color: '#9A2E20',
                      fontSize: '12.5px',
                      lineHeight: 1.45,
                    }}
                  >
                    {unlockError}
                  </p>
                )}

                {paymentsMode === 'test' ? (
                  <>
                    <button
                      type="button"
                      className="btn gold"
                      style={{marginTop: '14px'}}
                      disabled={unlocking}
                      onClick={() => handleTestUnlock()}
                    >
                      {unlocking
                        ? 'Unlocking & preparing your plan…'
                        : 'Test mode: unlock without payment'}
                      {!unlocking && (
                        <small>
                          {products[selectedProduct].label} · ₹
                          {products[selectedProduct].amount.toLocaleString('en-IN')} (no charge)
                        </small>
                      )}
                    </button>
                    <p
                      className="cs"
                      style={{textAlign: 'center', fontSize: '12px', marginTop: '8px'}}
                    >
                      Test mode is active on this preview. No money is charged.
                    </p>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn gold"
                      style={{marginTop: '14px', opacity: 0.65}}
                      disabled
                    >
                      Live Razorpay checkout coming soon · ₹
                      {products[selectedProduct].amount.toLocaleString('en-IN')}
                    </button>
                    <p
                      className="cs"
                      style={{textAlign: 'center', fontSize: '12px', marginTop: '8px'}}
                    >
                      Live payment gateway is not enabled yet.
                    </p>
                  </>
                )}
              </>
            )}

            {pay.stage === 'pick' && isGuideCallSheet && (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <b style={{fontSize: '17px'}}>Request a Guide call</b>
                  <button
                    type="button"
                    aria-label="Close"
                    style={{padding: '6px'}}
                    disabled={unlocking}
                    onClick={() => {
                      setUnlockError(null);
                      cancelPay();
                    }}
                  >
                    <Icon name="close" />
                  </button>
                </div>

                <div className="card" style={{marginTop: '12px', padding: '14px'}}>
                  <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
                    <b style={{fontSize: '14.5px'}}>{products.guide_call.label}</b>
                    <b style={{fontSize: '15px'}}>
                      ₹{products.guide_call.amount.toLocaleString('en-IN')}
                    </b>
                  </div>
                  <p className="cs" style={{margin: '4px 0 0', fontSize: '12.5px'}}>
                    {products.guide_call.subtitle} Pick 2–3 preferred windows next and your guide
                    will confirm a slot.
                  </p>
                </div>

                {unlockError && (
                  <p
                    role="alert"
                    style={{
                      marginTop: '10px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: '#FDF0EE',
                      color: '#9A2E20',
                      fontSize: '12.5px',
                      lineHeight: 1.45,
                    }}
                  >
                    {unlockError}
                  </p>
                )}

                {paymentsMode === 'test' ? (
                  <>
                    <button
                      type="button"
                      className="btn gold"
                      style={{marginTop: '14px'}}
                      disabled={unlocking}
                      onClick={() => handleTestUnlock('guide_call')}
                    >
                      {unlocking
                        ? 'Unlocking call request…'
                        : 'Test mode: unlock without payment'}
                      {!unlocking && (
                        <small>Guide Call · ₹499 (no charge)</small>
                      )}
                    </button>
                    <p
                      className="cs"
                      style={{textAlign: 'center', fontSize: '12px', marginTop: '8px'}}
                    >
                      Test mode is active on this preview. No money is charged.
                    </p>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn gold"
                      style={{marginTop: '14px', opacity: 0.65}}
                      disabled
                    >
                      Live Razorpay checkout coming soon · ₹499
                    </button>
                    <p
                      className="cs"
                      style={{textAlign: 'center', fontSize: '12px', marginTop: '8px'}}
                    >
                      Live payment gateway is not enabled yet.
                    </p>
                  </>
                )}
              </>
            )}

            {pay.stage === 'pick' && !isClarityPackSheet && !isGuideCallSheet && (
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
