import React, {useEffect, useRef, useState} from 'react';
import {
  RecaptchaVerifier,
  reauthenticateWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import {auth} from '../../lib/firebase';
import {needsRecentLoginForDeletion} from '../../lib/userProfileService';
import {
  formatBirthDateDisplay,
  formatBirthPlaceDisplay,
  formatBirthTimeDisplay,
} from '../../lib/validation';
import {useAppStore} from '../../store/useAppStore';
import type {BirthPlace, SituationKey, TimeConfidence} from '../../types/divtara';
import {PlaceAutocomplete} from '../PlaceAutocomplete';
import {Icon} from '../SvgSprites';
import {OverlayTopBar} from './OverlayTopBar';

const CONFIDENCE_OPTIONS: {value: TimeConfidence; label: string}[] = [
  {value: 'exact', label: 'Exact'},
  {value: 'approximate', label: 'Approximate'},
  {value: 'unknown', label: 'Unknown'},
];

const FALLBACK_SITUATIONS: {key: SituationKey; label: string}[] = [
  {key: 'career', label: 'Career'},
  {key: 'love', label: 'Relationships'},
  {key: 'money', label: 'Money'},
  {key: 'family', label: 'Family'},
  {key: 'decision', label: 'A big decision'},
  {key: 'stuck', label: 'Feeling stuck'},
];

export const ProfileOverlay: React.FC = () => {
  const {
    state,
    initials,
    openOverlay,
    saveProfileEdits,
    deleteAccountAndData,
    signOutUser,
    showToast,
  } = useAppStore();

  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view');

  // Edit form draft state
  const [draftName, setDraftName] = useState(state.name);
  const [draftDob, setDraftDob] = useState(state.dob);
  const [draftTob, setDraftTob] = useState(state.tob);
  const [draftConf, setDraftConf] = useState<TimeConfidence>(state.timeConfidence);
  const [draftPobText, setDraftPobText] = useState(state.pob);
  const [draftPlace, setDraftPlace] = useState<BirthPlace | null>(state.birthPlace);
  const [draftSit, setDraftSit] = useState<SituationKey>(state.sit);
  const [draftCtx, setDraftCtx] = useState<number[]>(state.ctx[state.sit].slice());
  const [draftNote, setDraftNote] = useState(state.note);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation & optional re-auth state
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [reauthStage, setReauthStage] = useState<'idle' | 'otp'>('idle');
  const [reauthOtp, setReauthOtp] = useState('');
  const reauthConfirmRef = useRef<ConfirmationResult | null>(null);
  const reauthRecaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    return () => {
      if (reauthRecaptchaRef.current) {
        try {
          reauthRecaptchaRef.current.clear();
        } catch {
          // ignore
        }
        reauthRecaptchaRef.current = null;
      }
    };
  }, []);

  const enterEditMode = () => {
    setDraftName(state.name);
    setDraftDob(state.dob);
    setDraftTob(state.tob);
    setDraftConf(state.timeConfidence);
    setDraftPobText(state.pob || formatBirthPlaceDisplay(state.birthPlace));
    setDraftPlace(state.birthPlace);
    setDraftSit(state.sit);
    setDraftCtx(state.ctx[state.sit].slice());
    setDraftNote(state.note);
    setEditError(null);
    setMode('edit');
  };

  const handleSituationChange = (nextSit: SituationKey) => {
    setDraftSit(nextSit);
    setDraftCtx(state.ctx[nextSit]?.slice() ?? [0, 0, 0]);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setEditError(null);
    setSaving(true);
    try {
      const result = await saveProfileEdits({
        name: draftName,
        birthDate: draftDob,
        birthTime: draftConf === 'unknown' ? null : draftTob,
        timeConfidence: draftConf,
        birthPlace: draftPlace,
        situation: draftSit,
        contextAnswers: draftCtx,
        note: draftNote,
      });
      if (!result.ok) {
        setEditError(result.error);
        setSaving(false);
        return;
      }
      setSaving(false);
      setMode('view');
    } catch {
      setEditError('Could not save your changes right now. Please try again.');
      setSaving(false);
    }
  };

  const startReauthForDelete = async () => {
    const user = auth.currentUser;
    if (!user || !user.phoneNumber) {
      setDeleteError('Please sign in again before deleting your account.');
      return;
    }
    setDeleteError(null);
    setDeleting(true);
    try {
      if (reauthRecaptchaRef.current) {
        try {
          reauthRecaptchaRef.current.clear();
        } catch {
          // ignore
        }
      }
      const verifier = new RecaptchaVerifier(auth, 'delete-recaptcha-container', {
        size: 'invisible',
      });
      reauthRecaptchaRef.current = verifier;
      const confirmation = await reauthenticateWithPhoneNumber(
        user,
        user.phoneNumber,
        verifier
      );
      reauthConfirmRef.current = confirmation;
      setReauthOtp('');
      setReauthStage('otp');
      showToast('Verification code sent to confirm deletion.');
    } catch {
      setDeleteError('Could not send a verification code. Please sign out and sign in again.');
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleting) return;
    setDeleteError(null);

    if (reauthStage === 'idle' && needsRecentLoginForDeletion()) {
      await startReauthForDelete();
      return;
    }

    setDeleting(true);
    try {
      if (reauthStage === 'otp') {
        const code = reauthOtp.trim().replace(/\D/g, '');
        if (code.length !== 6 || !reauthConfirmRef.current) {
          setDeleteError('Enter the 6-digit code sent to your phone.');
          setDeleting(false);
          return;
        }
        await reauthConfirmRef.current.confirm(code);
      }

      await deleteAccountAndData();
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as {code?: unknown}).code)
          : '';
      if (code === 'auth/requires-recent-login') {
        setDeleting(false);
        await startReauthForDelete();
        return;
      }
      if (code === 'auth/invalid-verification-code') {
        setDeleteError('That 6-digit code did not match. Please try again.');
      } else {
        setDeleteError('Could not complete deletion right now. Please try again.');
      }
      setDeleting(false);
    }
  };

  const displayName = state.name.trim() || 'Friend';
  const dobLabel = state.dob ? formatBirthDateDisplay(state.dob) : 'Date not set';
  const tobLabel = formatBirthTimeDisplay(
    state.timeConfidence === 'unknown' ? null : state.tob,
    state.timeConfidence
  );
  const placeLabel =
    state.birthPlace?.city || state.pob || 'Place not set';

  const currentQuestions = state.onboarding?.contextQuestions[state.sit] ?? [];
  const currentCtx = state.ctx[state.sit] ?? [];
  const contextChips = currentQuestions
    .map((q, idx) => q.options[currentCtx[idx]]?.chip)
    .filter((chip): chip is string => Boolean(chip));

  const situations = state.onboarding?.situations ?? FALLBACK_SITUATIONS;
  const draftQuestions = state.onboarding?.contextQuestions[draftSit] ?? [];

  if (mode === 'delete') {
    return (
      <>
        <OverlayTopBar title="Delete my data" />
        <div className="sec" style={{paddingBottom: '28px'}}>
          <div className="card">
            <div className="ct" style={{fontSize: '18px', color: 'var(--red)'}}>
              Delete your account and data?
            </div>
            <p className="cs" style={{marginTop: '8px'}}>
              This permanently removes your profile, birth details, consent record, notes,
              plans, questions, and phone login account. This cannot be undone.
            </p>

            {reauthStage === 'otp' && (
              <div className="fld" style={{marginTop: '14px'}}>
                <label htmlFor="delete-otp">
                  Enter the 6-digit SMS code sent to {state.phone} to confirm
                </label>
                <input
                  className="inp otp-inp"
                  id="delete-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="• • • • • •"
                  value={reauthOtp}
                  onChange={(e) => setReauthOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  disabled={deleting}
                />
              </div>
            )}

            {deleteError && (
              <div className="errbox" role="alert">
                {deleteError}
              </div>
            )}

            <div id="delete-recaptcha-container" />

            <div style={{display: 'grid', gap: '8px', marginTop: '18px'}}>
              <button
                type="button"
                className="btn danger"
                disabled={deleting || (reauthStage === 'otp' && reauthOtp.length !== 6)}
                onClick={handleConfirmDelete}
              >
                {deleting
                  ? 'Deleting your data…'
                  : reauthStage === 'otp'
                    ? 'Verify code and delete permanently'
                    : 'Permanently delete my data'}
              </button>
              <button
                type="button"
                className="btn soft"
                disabled={deleting}
                onClick={() => {
                  setMode('view');
                  setReauthStage('idle');
                  setDeleteError(null);
                }}
              >
                Keep my account
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (mode === 'edit') {
    return (
      <>
        <OverlayTopBar title="Edit profile" />
        <form className="sec" style={{paddingBottom: '28px'}} onSubmit={handleSaveEdit}>
          <div className="card">
            <div className="ct">About you</div>

            <div className="fld">
              <label htmlFor="ep-name">Your name</label>
              <input
                className="inp"
                id="ep-name"
                value={draftName}
                maxLength={60}
                onChange={(e) => setDraftName(e.target.value)}
              />
            </div>

            <div className="two">
              <div className="fld">
                <label htmlFor="ep-dob">Date of birth</label>
                <input
                  className="inp"
                  id="ep-dob"
                  type="date"
                  value={draftDob}
                  onChange={(e) => setDraftDob(e.target.value)}
                />
              </div>
              <div className="fld">
                <label htmlFor="ep-tob">Time of birth</label>
                <input
                  className="inp"
                  id="ep-tob"
                  type="time"
                  value={draftConf === 'unknown' ? '' : draftTob}
                  disabled={draftConf === 'unknown'}
                  onChange={(e) => setDraftTob(e.target.value)}
                />
              </div>
            </div>

            <div className="q">
              <div className="ql">Birth time certainty</div>
              <div className="opts">
                {CONFIDENCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className="opt"
                    aria-pressed={draftConf === opt.value}
                    onClick={() => {
                      setDraftConf(opt.value);
                      if (opt.value === 'unknown') setDraftTob('');
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <PlaceAutocomplete
              id="ep-pob"
              value={draftPobText}
              selectedPlace={draftPlace}
              onTextChange={(txt) => {
                setDraftPobText(txt);
                if (draftPlace && formatBirthPlaceDisplay(draftPlace) !== txt) {
                  setDraftPlace(null);
                }
              }}
              onSelectPlace={setDraftPlace}
            />
          </div>

          <div className="card">
            <div className="ct">Your life right now</div>

            <div className="q">
              <div className="ql">What matters most right now?</div>
              <div className="opts">
                {situations.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    className="opt"
                    aria-pressed={draftSit === s.key}
                    onClick={() => handleSituationChange(s.key)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {draftQuestions.map((q, qi) => (
              <div className="q" key={q.label}>
                <div className="ql">{q.label}</div>
                <div className="opts">
                  {q.options.map((opt, oi) => (
                    <button
                      key={opt.label}
                      type="button"
                      className="opt"
                      aria-pressed={draftCtx[qi] === oi}
                      onClick={() => {
                        const next = draftCtx.slice();
                        next[qi] = oi;
                        setDraftCtx(next);
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <div className="fld">
              <label htmlFor="ep-note">Anything else we should know? (optional)</label>
              <input
                className="inp"
                id="ep-note"
                value={draftNote}
                maxLength={90}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="e.g. Moving to Pune next year"
              />
            </div>
          </div>

          {editError && (
            <div className="errbox" role="alert">
              {editError}
            </div>
          )}

          <div style={{display: 'grid', gap: '8px'}}>
            <button type="submit" className="btn gold" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            <button
              type="button"
              className="btn soft"
              disabled={saving}
              onClick={() => setMode('view')}
            >
              Cancel
            </button>
          </div>
        </form>
      </>
    );
  }

  return (
    <>
      <OverlayTopBar title="Your profile" />
      <div className="sec" style={{paddingBottom: '28px'}}>
        <div className="card" style={{display: 'flex', gap: '14px', alignItems: 'center'}}>
          <div className="av" style={{width: '56px', height: '56px', fontSize: '20px'}}>
            {initials}
          </div>
          <div>
            <div className="ct" style={{fontSize: '18px'}}>
              {displayName}
            </div>
            <div className="cs" style={{margin: 0}}>
              {dobLabel} · {tobLabel} · {placeLabel}
            </div>
            {state.phone && (
              <div className="cs" style={{margin: '2px 0 0', fontSize: '12px'}}>
                {state.phone}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="ct">Your life right now</div>
          <div className="chips" style={{margin: '10px 0'}}>
            {contextChips.map((chip) => (
              <span className="chip" key={chip}>
                {chip}
              </span>
            ))}
            {state.note ? <span className="chip g">“{state.note}”</span> : null}
          </div>
          <button type="button" className="btn soft" onClick={enterEditMode}>
            Update my details
          </button>
          <p className="cs" style={{fontSize: '12px'}}>
            Your guide checks these with you at every check-in.
          </p>
        </div>

        <div className="card lst">
          <button type="button" className="li" onClick={() => openOverlay('chart')}>
            <span className="ib">
              <Icon name="chart" />
            </span>
            <span>
              <b>My birth chart</b>
            </span>
            <span>
              <Icon name="chev" />
            </span>
          </button>

          <button type="button" className="li" onClick={() => openOverlay('engine')}>
            <span className="ib">
              <Icon name="doc" />
            </span>
            <span>
              <b>How my advice is made</b>
            </span>
            <span>
              <Icon name="chev" />
            </span>
          </button>
        </div>

        <div className="card" style={{display: 'grid', gap: '10px'}}>
          <div className="ct">Account & privacy</div>
          <p className="cs" style={{marginTop: 0, fontSize: '12.5px'}}>
            Your birth details are stored privately in India (Mumbai region) and never shared
            without your consent.
          </p>
          <button type="button" className="btn soft" onClick={() => void signOutUser()}>
            Sign out
          </button>
          <button
            type="button"
            className="btn danger-line"
            onClick={() => {
              setDeleteError(null);
              setReauthStage('idle');
              setMode('delete');
            }}
          >
            Delete my data
          </button>
        </div>
      </div>
    </>
  );
};
