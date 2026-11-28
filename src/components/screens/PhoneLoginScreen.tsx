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

declare global {
  interface Window {
    grecaptcha?: {
      reset: (widgetId?: number) => void;
    };
  }
}

export interface AuthErrorInfo {
  code: string | null;
  message: string;
  friendly: string;
}

export function extractAuthErrorInfo(error: unknown): AuthErrorInfo {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code?: unknown}).code || '') || null
      : null;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as {message?: unknown}).message || '')
        : String(error ?? '');

  let friendly: string;
  switch (code) {
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      friendly = 'Please enter a valid mobile number (e.g. 9876543210 or +919876543210).';
      break;
    case 'auth/too-many-requests':
      friendly = 'Too many attempts right now. Please wait a few minutes and try again.';
      break;
    case 'auth/quota-exceeded':
      friendly = 'SMS quota for this project has been reached. Please try again later.';
      break;
    case 'auth/invalid-verification-code':
      friendly = 'That 6-digit code did not match. Please check the SMS and try again.';
      break;
    case 'auth/code-expired':
      friendly = 'That code has expired. Tap resend to get a fresh one.';
      break;
    case 'auth/operation-not-allowed':
      if (/region/i.test(message)) {
        friendly =
          'SMS for this region is not enabled yet in Firebase Authentication (Settings → SMS region policy).';
      } else {
        friendly =
          'Phone sign-in is not enabled yet in Firebase Authentication for this project.';
      }
      break;
    case 'auth/billing-not-enabled':
      friendly =
        'SMS delivery requires billing to be enabled on the Firebase project (or use a configured test phone number).';
      break;
    case 'auth/unauthorized-domain':
      friendly = 'This preview domain is not yet listed under Firebase Authorized Domains.';
      break;
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
      friendly = 'Security check could not complete. Please try again.';
      break;
    case 'auth/network-request-failed':
      friendly = 'Network error while reaching Firebase. Check your connection and try again.';
      break;
    default:
      friendly = 'Could not complete verification right now. Please try again.';
      break;
  }

  return {code, message, friendly};
}

export const PhoneLoginScreen: React.FC = () => {
  const {goScreen, showToast} = useAppStore();
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [stage, setStage] = useState<'phone' | 'otp'>('phone');
  const [busy, setBusy] = useState(false);
  const [errorInfo, setErrorInfo] = useState<AuthErrorInfo | null>(null);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaWidgetIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore cleanup errors
        }
        recaptchaRef.current = null;
        recaptchaWidgetIdRef.current = null;
      }
    };
  }, []);

  const getOrCreateRecaptcha = async (): Promise<RecaptchaVerifier> => {
    if (recaptchaRef.current) {
      return recaptchaRef.current;
    }
    const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
      size: 'invisible',
    });
    recaptchaRef.current = verifier;
    try {
      recaptchaWidgetIdRef.current = await verifier.render();
    } catch {
      recaptchaWidgetIdRef.current = null;
    }
    return verifier;
  };

  const resetRecaptchaAfterFailure = () => {
    const widgetId = recaptchaWidgetIdRef.current;
    if (widgetId !== null && typeof window !== 'undefined' && window.grecaptcha?.reset) {
      try {
        window.grecaptcha.reset(widgetId);
        return;
      } catch {
        // Fall through to full clear if widget reset fails
      }
    }
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // ignore
      }
      recaptchaRef.current = null;
      recaptchaWidgetIdRef.current = null;
    }
  };

  const handleAuthFailure = (error: unknown) => {
    const info = extractAuthErrorInfo(error);
    console.error('[Firebase Phone Auth]', {
      code: info.code,
      message: info.message,
    });
    setErrorInfo(info);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorInfo(null);

    const e164 = normalizePhoneNumber(phoneInput);
    if (!e164) {
      setErrorInfo({
        code: null,
        message: 'Invalid phone input format',
        friendly:
          'Enter a valid 10-digit Indian mobile number, or include your country code.',
      });
      return;
    }

    setBusy(true);
    try {
      const verifier = await getOrCreateRecaptcha();
      const confirmation = await signInWithPhoneNumber(auth, e164, verifier);
      confirmationRef.current = confirmation;
      setNormalizedPhone(e164);
      setOtpInput('');
      setStage('otp');
      showToast('Verification code sent via SMS.');
    } catch (error) {
      resetRecaptchaAfterFailure();
      handleAuthFailure(error);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorInfo(null);

    const code = otpInput.trim().replace(/\D/g, '');
    if (code.length !== 6) {
      setErrorInfo({
        code: null,
        message: 'OTP must be 6 digits',
        friendly: 'Please enter the 6-digit code sent to your phone.',
      });
      return;
    }
    if (!confirmationRef.current) {
      setStage('phone');
      setErrorInfo({
        code: null,
        message: 'Missing confirmationResult',
        friendly: 'Please request a new verification code.',
      });
      return;
    }

    setBusy(true);
    try {
      await confirmationRef.current.confirm(code);
      // Auth state listener in AppStore automatically routes to Consent, About, or Home
    } catch (error) {
      handleAuthFailure(error);
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!normalizedPhone || busy) return;
    setErrorInfo(null);
    setBusy(true);
    try {
      const verifier = await getOrCreateRecaptcha();
      const confirmation = await signInWithPhoneNumber(auth, normalizedPhone, verifier);
      confirmationRef.current = confirmation;
      setOtpInput('');
      showToast('A fresh verification code has been sent.');
    } catch (error) {
      resetRecaptchaAfterFailure();
      handleAuthFailure(error);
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
                setErrorInfo(null);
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
                    setErrorInfo(null);
                  }}
                >
                  Change number
                </button>
              </div>
            </form>
          )}

          {errorInfo && (
            <div className="errbox" role="alert">
              <div>{errorInfo.friendly}</div>
              {import.meta.env.DEV && errorInfo.code && (
                <div className="errcode">{errorInfo.code}</div>
              )}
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
