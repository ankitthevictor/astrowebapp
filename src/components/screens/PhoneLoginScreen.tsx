import React, {useEffect, useRef, useState} from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import {BRAND_NAME} from '../../../config/brand';
import {auth} from '../../lib/firebase';
import {normalizePhoneNumber} from '../../lib/validation';
import {useAppStore} from '../../store/useAppStore';
import {Icon} from '../SvgSprites';

function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code?: unknown}).code)
      : '';
  switch (code) {
    case 'auth/invalid-phone-number':
      return 'Please enter a valid mobile number (e.g. 9876543210 or +919876543210).';
    case 'auth/too-many-requests':
      return 'Too many attempts right now. Please wait a few minutes and try again.';
    case 'auth/invalid-verification-code':
      return 'That 6-digit code did not match. Please check the SMS and try again.';
    case 'auth/code-expired':
      return 'That code has expired. Tap resend to get a fresh one.';
    case 'auth/operation-not-allowed':
      return 'Phone sign-in is not enabled yet in Firebase Authentication for this project.';
    case 'auth/unauthorized-domain':
      return 'This preview domain is not yet listed under Firebase Authorized Domains.';
    case 'auth/captcha-check-failed':
      return 'Security check could not complete. Please refresh and try again.';
    default:
      return 'Could not complete verification right now. Please try again.';
  }
}

export const PhoneLoginScreen: React.FC = () => {
  const {goScreen, showToast} = useAppStore();
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [stage, setStage] = useState<'phone' | 'otp'>('phone');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore cleanup errors
        }
        recaptchaRef.current = null;
      }
    };
  }, []);

  const ensureRecaptcha = (): RecaptchaVerifier => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // ignore
      }
      recaptchaRef.current = null;
    }
    const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
      size: 'invisible',
    });
    recaptchaRef.current = verifier;
    return verifier;
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const e164 = normalizePhoneNumber(phoneInput);
    if (!e164) {
      setErrorMsg('Enter a valid 10-digit Indian mobile number, or include your country code.');
      return;
    }

    setBusy(true);
    try {
      const verifier = ensureRecaptcha();
      const confirmation = await signInWithPhoneNumber(auth, e164, verifier);
      confirmationRef.current = confirmation;
      setNormalizedPhone(e164);
      setOtpInput('');
      setStage('otp');
      showToast('Verification code sent via SMS.');
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const code = otpInput.trim().replace(/\D/g, '');
    if (code.length !== 6) {
      setErrorMsg('Please enter the 6-digit code sent to your phone.');
      return;
    }
    if (!confirmationRef.current) {
      setStage('phone');
      setErrorMsg('Please request a new verification code.');
      return;
    }

    setBusy(true);
    try {
      await confirmationRef.current.confirm(code);
      // Auth state listener in AppStore automatically routes to Consent, About, or Home
    } catch (error) {
      setErrorMsg(mapAuthError(error));
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!normalizedPhone || busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const verifier = ensureRecaptcha();
      const confirmation = await signInWithPhoneNumber(auth, normalizedPhone, verifier);
      confirmationRef.current = confirmation;
      setOtpInput('');
      showToast('A fresh verification code has been sent.');
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flow flow-step">
      <div className="flow-inner">
        <div className="sth">
          <button
            type="button"
            className="back"
            onClick={() => {
              if (stage === 'otp') {
                setStage('phone');
                setErrorMsg(null);
              } else {
                goScreen('welcome');
              }
            }}
          >
            <Icon name="back" /> Back
          </button>
        </div>

        <div className="flow-pad">
          <h1 className="big" style={{fontSize: '25px'}}>
            {stage === 'phone' ? 'Sign in with your phone' : 'Enter the 6-digit code'}
          </h1>
          <p className="cs">
            {stage === 'phone'
              ? `We’ll send a one-time SMS code to keep your ${BRAND_NAME} profile private and synced across devices.`
              : `We sent an SMS code to ${normalizedPhone}.`}
          </p>

          {stage === 'phone' ? (
            <form id="phone-login-form" onSubmit={handleSendOtp}>
              <div className="fld">
                <label htmlFor="f-phone">Mobile number</label>
                <div className="phone-row">
                  <span className="phone-cc" aria-hidden="true">
                    +91
                  </span>
                  <input
                    className="inp"
                    id="f-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="98765 43210"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    disabled={busy}
                  />
                </div>
              </div>
              <p className="cs" style={{fontSize: '12.5px', marginTop: '8px'}}>
                Outside India? Include your country code starting with +.
              </p>
            </form>
          ) : (
            <form id="otp-verify-form" onSubmit={handleVerifyOtp}>
              <div className="fld">
                <label htmlFor="f-otp">One-time code</label>
                <input
                  className="inp otp-inp"
                  id="f-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="• • • • • •"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  disabled={busy}
                />
              </div>

              <div style={{display: 'flex', gap: '16px', marginTop: '10px', flexWrap: 'wrap'}}>
                <button
                  type="button"
                  className="lnk"
                  disabled={busy}
                  onClick={handleResend}
                >
                  Resend code
                </button>
                <button
                  type="button"
                  className="lnk"
                  disabled={busy}
                  onClick={() => {
                    setStage('phone');
                    setErrorMsg(null);
                  }}
                >
                  Change number
                </button>
              </div>
            </form>
          )}

          {errorMsg && (
            <div className="errbox" role="alert">
              {errorMsg}
            </div>
          )}

          <div id="recaptcha-container" />
        </div>

        <div className="fixed">
          {stage === 'phone' ? (
            <button
              type="submit"
              form="phone-login-form"
              className="btn gold"
              disabled={busy || phoneInput.trim().length < 7}
            >
              {busy ? 'Sending code…' : 'Send verification code'}
            </button>
          ) : (
            <button
              type="submit"
              form="otp-verify-form"
              className="btn gold"
              disabled={busy || otpInput.trim().length !== 6}
            >
              {busy ? 'Verifying…' : 'Verify and continue'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
