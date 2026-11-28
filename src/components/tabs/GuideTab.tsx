import React, {useEffect, useMemo, useState} from 'react';
import {api} from '../../lib/api';
import {
  buildCallIcs,
  downloadIcsFile,
  formatIstDateTime,
  formatTimeUntilJoinWindow,
  isJoinCallEnabled,
  isSafeHttpsUrl,
} from '../../lib/ics';
import {useAppStore} from '../../store/useAppStore';
import type {
  CallLanguage,
  CallTimeWindow,
  CallWindowSlot,
  GuideApiResponse,
} from '../../types/divtara';
import {Icon} from '../SvgSprites';

const CALL_SLOTS: CallWindowSlot[] = ['Morning', 'Afternoon', 'Evening'];
const CALL_LANGUAGES: CallLanguage[] = ['English', 'Hindi', 'Hinglish', 'Kannada'];

function formatIsoDateOffset(daysFromToday: number): string {
  const dt = new Date(Date.now() + daysFromToday * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function formatReadableDate(isoDate: string): string {
  const dt = new Date(`${isoDate}T06:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

export const GuideTab: React.FC = () => {
  const {
    state,
    sendChatReply,
    openPay,
    submitCallRequest,
    refreshCallRequest,
    showToast,
  } = useAppStore();

  const [data, setData] = useState<GuideApiResponse | null>(null);
  const [windows, setWindows] = useState<CallTimeWindow[]>(() => [
    {date: formatIsoDateOffset(1), slot: 'Morning'},
    {date: formatIsoDateOffset(2), slot: 'Evening'},
  ]);
  const [language, setLanguage] = useState<CallLanguage>('English');
  const [question, setQuestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showNewRequestForm, setShowNewRequestForm] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const isDev = import.meta.env.DEV;
  const minDate = useMemo(() => formatIsoDateOffset(0), []);

  useEffect(() => {
    let active = true;
    api
      .getGuide(state.sit, state.name)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.sit, state.name]);

  // Refresh the clock every 30s so the 10-minute join window unlocks live.
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const call = state.callRequest;
  const hasGuideCallEntitlement = Boolean(state.entitlement?.guideCallIncluded);

  const handleWindowChange = (index: number, patch: Partial<CallTimeWindow>) => {
    setWindows((prev) => prev.map((w, i) => (i === index ? {...w, ...patch} : w)));
  };

  const handleAddThirdWindow = () => {
    if (windows.length >= 3) return;
    setWindows((prev) => [...prev, {date: formatIsoDateOffset(3), slot: 'Afternoon'}]);
  };

  const handleRemoveWindow = (index: number) => {
    if (windows.length <= 2) return;
    setWindows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = question.trim();
    if (!trimmed) {
      setFormError('Please add one short question for your guide.');
      return;
    }
    if (trimmed.length > 300) {
      setFormError('Please keep your question within 300 characters.');
      return;
    }
    if (windows.length < 2 || windows.length > 3) {
      setFormError('Please share 2 or 3 preferred time windows.');
      return;
    }

    setSubmitting(true);
    const res = await submitCallRequest({
      windows,
      language,
      question: trimmed,
    });
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setQuestion('');
    setShowNewRequestForm(false);
  };

  const handleRefreshStatus = async () => {
    setRefreshing(true);
    await refreshCallRequest();
    setRefreshing(false);
    showToast('Call status updated.');
  };

  const handleDownloadIcs = () => {
    if (!call || !call.scheduledAt) return;
    const guideLabel = call.guideName || data?.guide.name || 'Your Divtara Guide';
    const safeMeet = isSafeHttpsUrl(call.meetLink) ? call.meetLink! : 'https://divtara.app';
    const ics = buildCallIcs({
      id: call.id,
      title: `Divtara Guide Call with ${guideLabel}`,
      description: `20-minute private call with ${guideLabel}.\\nJoin link: ${safeMeet}\\nYour question: ${call.question}`,
      location: safeMeet,
      startIso: call.scheduledAt,
      durationMinutes: 20,
    });
    downloadIcsFile(`divtara-guide-call-${call.id.slice(0, 8)}.ics`, ics);
    showToast('Calendar invite (.ics) downloaded.');
  };

  const guideCard = data && (
    <div className="card">
      <div style={{display: 'flex', gap: '14px', alignItems: 'center'}}>
        <div className="av" style={{width: '64px', height: '64px', fontSize: '22px'}}>
          {data.guide.initials}
        </div>
        <div>
          <div className="ct" style={{fontSize: '18px'}}>
            {call?.guideName || data.guide.name}
          </div>
          <div className="cs" style={{margin: 0}}>
            {data.guide.role}
          </div>
          <div className="chips" style={{marginTop: '6px'}}>
            {data.guide.languages.map((lang) => (
              <span className="chip" key={lang}>
                {lang}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const renderRequestForm = () => (
    <form className="card" onSubmit={handleSubmitRequest}>
      <div className="lbl2">Step 1 · Share your preferences</div>
      <div className="ct" style={{marginTop: '4px'}}>
        Request your 20-minute guide call
      </div>
      <p className="cs">
        Pick 2–3 time windows that work for you. Our team will confirm one slot and send your call
        link.
      </p>

      <div style={{display: 'grid', gap: '10px', marginTop: '14px'}}>
        {windows.map((win, idx) => (
          <div
            key={`win-${idx}`}
            style={{
              padding: '10px',
              borderRadius: '12px',
              background: 'var(--soft)',
              display: 'grid',
              gap: '8px',
            }}
          >
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
              <span className="lbl2" style={{margin: 0}}>
                Option {idx + 1}
              </span>
              {windows.length > 2 && (
                <button
                  type="button"
                  onClick={() => handleRemoveWindow(idx)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--ink-3)',
                    fontSize: '12px',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                  }}
                >
                  Remove
                </button>
              )}
            </div>
            <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px'}}>
              <input
                type="date"
                className="inp"
                min={minDate}
                required
                value={win.date}
                onChange={(e) => handleWindowChange(idx, {date: e.target.value})}
                aria-label={`Preferred date ${idx + 1}`}
              />
              <select
                className="inp"
                value={win.slot}
                onChange={(e) =>
                  handleWindowChange(idx, {slot: e.target.value as CallWindowSlot})
                }
                aria-label={`Preferred time of day ${idx + 1}`}
              >
                {CALL_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>

      {windows.length < 3 && (
        <button
          type="button"
          className="btn line"
          style={{marginTop: '10px', padding: '10px 14px', fontSize: '13.5px'}}
          onClick={handleAddThirdWindow}
        >
          + Add a 3rd window (optional)
        </button>
      )}

      <div style={{marginTop: '16px'}}>
        <div className="lbl2">Language</div>
        <div className="chips" style={{marginTop: '8px', flexWrap: 'wrap'}}>
          {CALL_LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              className={`chip${language === lang ? ' g' : ''}`}
              aria-pressed={language === lang}
              onClick={() => setLanguage(lang)}
              style={{padding: '8px 13px', cursor: 'pointer'}}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      <div className="fld" style={{marginTop: '16px'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
          <label className="lbl2" htmlFor="guide-call-question" style={{margin: 0}}>
            One question for your guide
          </label>
          <span style={{fontSize: '11.5px', color: 'var(--ink-3)'}}>
            {question.length}/300
          </span>
        </div>
        <textarea
          id="guide-call-question"
          className="inp"
          rows={3}
          maxLength={300}
          required
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="What feels most important to think through together?"
          style={{marginTop: '6px', resize: 'vertical', minHeight: '78px'}}
        />
      </div>

      {formError && (
        <p style={{color: '#9A2E20', fontSize: '13px', marginTop: '8px'}}>{formError}</p>
      )}

      <button
        type="submit"
        className="btn gold"
        disabled={submitting}
        style={{marginTop: '14px'}}
      >
        {submitting ? 'Sending your request…' : 'Send call request'}
      </button>
    </form>
  );

  const renderCallStatusCard = () => {
    if (!call) return null;

    if (call.status === 'requested' || call.status === 'confirming') {
      const isConfirming = call.status === 'confirming';
      return (
        <div className="card gold">
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <span className="lbl2" style={{margin: 0}}>
              {isConfirming ? 'Confirming your time' : 'Call requested'}
            </span>
            <span className="chip">{isConfirming ? 'Confirming' : 'Requested'}</span>
          </div>
          <div className="ct" style={{marginTop: '8px'}}>
            {isConfirming
              ? 'We are checking guide availability for your windows'
              : 'We received your preferred times'}
          </div>
          <p className="cs" style={{color: 'var(--ink)'}}>
            Once confirmed, your call time (in IST), calendar invite, and join button will appear
            right here.
          </p>

          <div
            style={{
              marginTop: '12px',
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'rgba(255,255,255,0.75)',
              display: 'grid',
              gap: '6px',
              fontSize: '13.5px',
            }}
          >
            <div>
              <strong>Preferred windows:</strong>{' '}
              {call.windows
                .map((w) => `${formatReadableDate(w.date)} · ${w.slot}`)
                .join(' / ')}
            </div>
            <div>
              <strong>Language:</strong> {call.language}
            </div>
            <div>
              <strong>Your question:</strong> {call.question}
            </div>
          </div>

          <div style={{display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap'}}>
            <button
              type="button"
              className="btn line"
              disabled={refreshing}
              onClick={handleRefreshStatus}
              style={{flex: 1, minWidth: '140px'}}
            >
              {refreshing ? 'Checking…' : 'Refresh status'}
            </button>
            {isDev && (
              <a
                href="/console/calls"
                className="btn line"
                style={{
                  flex: 1,
                  minWidth: '140px',
                  textAlign: 'center',
                  textDecoration: 'none',
                }}
              >
                Open Calls Console (dev)
              </a>
            )}
          </div>
        </div>
      );
    }

    if (call.status === 'scheduled' && call.scheduledAt) {
      const joinOpen = isJoinCallEnabled(call.scheduledAt, nowMs);
      const safeMeetUrl = isSafeHttpsUrl(call.meetLink) ? call.meetLink! : null;
      const joinHint = formatTimeUntilJoinWindow(call.scheduledAt, nowMs);

      return (
        <div className="card gold">
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <span className="lbl2" style={{margin: 0}}>
              Your call is confirmed
            </span>
            <span className="chip g">Scheduled</span>
          </div>
          <div className="big" style={{marginTop: '6px', fontSize: '20px'}}>
            {formatIstDateTime(call.scheduledAt)}
          </div>
          <div className="cs" style={{color: 'var(--ink)'}}>
            20 minutes · with {call.guideName || data?.guide.name || 'your guide'} · {call.language}
          </div>

          <div
            style={{
              marginTop: '10px',
              padding: '10px 12px',
              borderRadius: '12px',
              background: 'rgba(255,255,255,0.75)',
              fontSize: '13.5px',
            }}
          >
            <strong>Your question:</strong> {call.question}
          </div>

          <div style={{display: 'grid', gap: '8px', marginTop: '14px'}}>
            {joinOpen && safeMeetUrl ? (
              <a
                href={safeMeetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  textDecoration: 'none',
                }}
              >
                <Icon name="phone" /> Join call
              </a>
            ) : (
              <button
                type="button"
                className="btn"
                disabled
                style={{
                  opacity: 0.55,
                  cursor: 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                <Icon name="phone" /> Join call
              </button>
            )}

            <button type="button" className="btn line" onClick={handleDownloadIcs}>
              Add to calendar (.ics)
            </button>
          </div>

          <p className="cs" style={{marginTop: '8px', fontSize: '12.5px', textAlign: 'center'}}>
            {joinOpen ? 'Your call link is ready. Join when you are set.' : joinHint}
          </p>
        </div>
      );
    }

    if (call.status === 'completed') {
      return (
        <>
          <div className="card green">
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
              <span className="lbl2" style={{margin: 0}}>
                Call complete
              </span>
              <span className="chip g">Completed</span>
            </div>
            <div className="ct" style={{marginTop: '6px'}}>
              Your guide’s next step
            </div>
            <div className="cs" style={{color: 'var(--ink)', whiteSpace: 'pre-wrap'}}>
              {call.nextStep || data?.callNote || 'Take one steady step this week and notice what shifts.'}
            </div>
            {hasGuideCallEntitlement && (
              <button
                type="button"
                className="btn line"
                style={{marginTop: '12px'}}
                onClick={() => setShowNewRequestForm(true)}
              >
                Request another call
              </button>
            )}
          </div>

          <div className="card ink">
            <div className="ct">Keep {call.guideName || 'Tvisha'} as your guide?</div>
            <div className="cs">
              A call every month and a message before the dates that matter.
            </div>
            <button
              type="button"
              className="btn gold"
              style={{marginTop: '12px'}}
              onClick={() => openPay('circle')}
            >
              Join Guide Circle · ₹699 a month
            </button>
            <div
              className="cs"
              style={{textAlign: 'center', marginTop: '8px', fontSize: '12px'}}
            >
              Stop any time. Your plan stays free.
            </div>
          </div>
        </>
      );
    }

    if (call.status === 'cancelled') {
      return (
        <div className="card">
          <div className="lbl2">Previous request cancelled</div>
          <div className="ct" style={{marginTop: '4px'}}>
            Need a different time?
          </div>
          <p className="cs">
            {call.cancelReason || 'Your previous call request was cancelled. You can share new windows whenever you are ready.'}
          </p>
          {hasGuideCallEntitlement ? (
            <button
              type="button"
              className="btn gold"
              style={{marginTop: '10px'}}
              onClick={() => setShowNewRequestForm(true)}
            >
              Pick new time windows
            </button>
          ) : (
            <button
              type="button"
              className="btn gold"
              style={{marginTop: '10px'}}
              onClick={() => openPay('guide')}
            >
              Request a call · ₹499
            </button>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <>
      <div className="pgt">
        <h1>Guide</h1>
        <p>{state.member ? 'Your guide, Tvisha' : 'Talk to a real person'}</p>
      </div>

      {data && (
        <div className="sec">
          {state.member ? (
            <>
              {guideCard}
              <div className="card">
                <div style={{display: 'grid', gap: '8px'}}>
                  <div className="wam">{data.memberIntroMessage}</div>
                  {state.chat && (
                    <>
                      {state.chat.map((msg, idx) => (
                        <div className="wam me" key={`${msg}-${idx}`}>
                          {msg}
                        </div>
                      ))}
                      <div className="wam">{data.memberReplyMessage}</div>
                    </>
                  )}
                </div>
                {!state.chat && (
                  <div style={{display: 'flex', gap: '8px', marginTop: '10px'}}>
                    <button
                      type="button"
                      className="chip g"
                      style={{padding: '8px 14px'}}
                      onClick={() => sendChatReply('Yes, call me on Sunday')}
                    >
                      Yes, call me
                    </button>
                    <button
                      type="button"
                      className="chip"
                      style={{padding: '8px 14px'}}
                      onClick={() => sendChatReply('Let me think, thank you')}
                    >
                      Later
                    </button>
                  </div>
                )}
              </div>

              <div className="card">
                <div className="ct">Next call</div>
                <div className="cs">{data.nextCallLabel}</div>
              </div>
            </>
          ) : call && !showNewRequestForm ? (
            <>
              {guideCard}
              {renderCallStatusCard()}
            </>
          ) : hasGuideCallEntitlement ? (
            <>
              {guideCard}
              {renderRequestForm()}
            </>
          ) : (
            <>
              {guideCard}
              <div className="card">
                <div className="ct">What you get</div>
                {data.benefits.map((benefit) => (
                  <div
                    className="vp"
                    key={benefit}
                    style={{padding: '8px 0', gridTemplateColumns: '30px 1fr'}}
                  >
                    <span
                      className="ib"
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '9px',
                        background: 'var(--green-soft)',
                        color: 'var(--green)',
                      }}
                    >
                      <Icon name="check" />
                    </span>
                    <b style={{fontSize: '14px', fontWeight: 500}}>{benefit}</b>
                  </div>
                ))}
              </div>

              <div className="card">
                <div className="ct">How it works</div>
                <p className="cs" style={{marginBottom: 0}}>
                  After unlocking, share 2–3 preferred time windows, your language, and one
                  question. Our guide confirms a slot in IST and sends your private call link.
                </p>
              </div>

              <button
                type="button"
                className="btn gold"
                onClick={() => openPay('guide')}
              >
                Request a call · ₹499
                <small>20 minutes · fixed price</small>
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
};
