import React, {useState} from 'react';
import {BRAND_NAME} from '../../../config/brand';
import {useAppStore} from '../../store/useAppStore';
import {Icon} from '../SvgSprites';

export const ConsentScreen: React.FC = () => {
  const {submitConsent, signOutUser} = useAppStore();
  const [isOver18, setIsOver18] = useState(false);
  const [acceptedDataUse, setAcceptedDataUse] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canContinue = isOver18 && acceptedDataUse && !busy;

  const handleContinue = async () => {
    if (!canContinue) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await submitConsent();
    } catch {
      setErrorMsg('Could not save your consent right now. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="flow flow-step">
      <div className="flow-inner">
        <div className="sth">
          <div className="stxt">Before we begin</div>
        </div>

        <div className="flow-pad">
          <h1 className="big" style={{fontSize: '25px'}}>
            Your privacy comes first
          </h1>
          <p className="cs">
            {BRAND_NAME} uses your birth details and context answers only to prepare your
            guidance. You stay in control of your data at every step.
          </p>

          <div className="card" style={{marginTop: '16px', display: 'grid', gap: '14px'}}>
            <label className="consent-item">
              <input
                type="checkbox"
                checked={isOver18}
                onChange={(e) => setIsOver18(e.target.checked)}
              />
              <span>
                <b>I am 18 or older</b>
                <small>{BRAND_NAME} is designed for adults aged 18 and above.</small>
              </span>
            </label>

            <div style={{borderTop: '1px solid var(--line)'}} />

            <label className="consent-item">
              <input
                type="checkbox"
                checked={acceptedDataUse}
                onChange={(e) => setAcceptedDataUse(e.target.checked)}
              />
              <span>
                <b>
                  I agree my birth details and answers are used to prepare my guidance (
                  <button
                    type="button"
                    className="lnk-inline"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setShowPolicy(true);
                    }}
                  >
                    Privacy Policy
                  </button>
                  )
                </b>
                <small>
                  Stored privately in India (Mumbai region). You can edit or delete all your
                  data anytime from your profile.
                </small>
              </span>
            </label>
          </div>

          {errorMsg && (
            <div className="errbox" role="alert">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="fixed">
          <button
            type="button"
            className="btn gold"
            disabled={!canContinue}
            onClick={handleContinue}
          >
            {busy ? 'Saving…' : 'Continue'}
          </button>
          <button
            type="button"
            className="back"
            style={{justifySelf: 'center'}}
            disabled={busy}
            onClick={() => void signOutUser()}
          >
            Sign out
          </button>
        </div>
      </div>

      <div
        className={`sheetw${showPolicy ? ' on' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Privacy Policy"
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowPolicy(false);
        }}
      >
        <div className="sheet">
          <div className="grab" />
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <h2 className="big" style={{fontSize: '20px'}}>
              {BRAND_NAME} Privacy Policy
            </h2>
            <button
              type="button"
              className="back"
              onClick={() => setShowPolicy(false)}
              aria-label="Close privacy policy"
            >
              <Icon name="x" />
            </button>
          </div>

          <div style={{display: 'grid', gap: '10px', marginTop: '12px'}}>
            <p className="cs">
              <b>What we collect:</b> Your phone number for login, your name, birth date, birth
              time (and certainty), birth place coordinates, your current situation, and optional
              context note.
            </p>
            <p className="cs">
              <b>Why we collect it:</b> Strictly to calculate your birth chart timing and tailor
              practical guidance with your assigned guide. We never sell your details or share
              them with advertisers.
            </p>
            <p className="cs">
              <b>Where it is stored:</b> Encrypted in Google Cloud Firestore in Mumbai, India
              (asia-south1), in line with India’s Digital Personal Data Protection (DPDP) Act.
            </p>
            <p className="cs">
              <b>Your rights:</b> You can view, edit, or permanently delete your profile, consent
              records, guidance history, and login account at any time using “Delete my data” in
              Your profile.
            </p>
          </div>

          <button
            type="button"
            className="btn"
            style={{marginTop: '16px'}}
            onClick={() => setShowPolicy(false)}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
