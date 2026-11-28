import React, {useCallback, useEffect, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {api} from '../../lib/api';
import {auth} from '../../lib/firebase';
import {formatIstDateTime, isSafeHttpsUrl} from '../../lib/ics';
import type {CallListFilter, CallRequestRecord} from '../../types/ops';

const ADMIN_EMAIL = 'ankit.iitv@gmail.com';

const FILTER_TABS: {key: CallListFilter; label: string}[] = [
  {key: 'needs_scheduling', label: 'Needs scheduling'},
  {key: 'today', label: 'Today'},
  {key: 'upcoming', label: 'Upcoming'},
  {key: 'completed', label: 'Completed'},
  {key: 'cancelled', label: 'Cancelled'},
  {key: 'all', label: 'All'},
];

function defaultIstDatetimeLocal(): string {
  const dt = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

/**
 * Converts a datetime-local value interpreted in IST (Asia/Kolkata, UTC+05:30)
 * into an ISO-8601 UTC timestamp string.
 */
function istLocalToUtcIso(istDatetimeLocal: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(istDatetimeLocal)) return null;
  const parsed = new Date(`${istDatetimeLocal}:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function statusBadgeStyle(status: CallRequestRecord['status']): string {
  switch (status) {
    case 'scheduled':
      return 'bg-[#EAF5EE] text-[#1E6B3E]';
    case 'completed':
      return 'bg-[#E6EFFC] text-[#1D4E89]';
    case 'cancelled':
      return 'bg-[#FDF0EE] text-[#9A2E20]';
    case 'confirming':
      return 'bg-[#FFF5DF] text-[#946200]';
    default:
      return 'bg-[#F5F2EA] text-[#1C1F4D]';
  }
}

export const ConsoleCallsPage: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hasRole, setHasRole] = useState(false);

  const [filter, setFilter] = useState<CallListFilter>('needs_scheduling');
  const [calls, setCalls] = useState<CallRequestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elevating, setElevating] = useState(false);

  // Inline action drawers keyed by callId
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [istDateTime, setIstDateTime] = useState<string>(() => defaultIstDatetimeLocal());
  const [meetLink, setMeetLink] = useState('https://meet.google.com/');
  const [guideName, setGuideName] = useState('Tvisha R.');

  const [completingId, setCompletingId] = useState<string | null>(null);
  const [nextStepText, setNextStepText] = useState('');

  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const isDev = import.meta.env.DEV;

  const checkClaims = useCallback(async (u: User | null) => {
    if (!u) {
      setHasRole(false);
      return;
    }
    try {
      const tokenRes = await u.getIdTokenResult();
      const claims = tokenRes.claims;
      const authorized =
        claims.role === 'admin' ||
        claims.role === 'guide' ||
        claims.admin === true ||
        claims.guide === true ||
        (u.email === ADMIN_EMAIL && u.emailVerified);
      setHasRole(authorized);
    } catch {
      setHasRole(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      await checkClaims(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, [checkClaims]);

  const canAccess = hasRole || isDev;

  const loadCalls = useCallback(
    async (activeFilter: CallListFilter) => {
      if (!canAccess) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const idToken = user ? await user.getIdToken() : null;
        const res = await api.consoleListCalls(activeFilter, idToken);
        setCalls(res.calls);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load call requests.');
      } finally {
        setLoading(false);
      }
    },
    [canAccess, user]
  );

  useEffect(() => {
    if (authReady && canAccess) {
      void loadCalls(filter);
    }
  }, [authReady, canAccess, filter, loadCalls]);

  const handleGrantDevAdmin = async () => {
    if (!user) {
      setErrorMsg('Sign in with your test phone number on the main app first, then click here.');
      return;
    }
    setElevating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = await user.getIdToken();
      const res = await api.devGrantAdmin(idToken);
      await user.getIdToken(true);
      await checkClaims(user);
      setStatusMsg(
        res.customClaimsUpdated
          ? `Granted admin custom claims to ${res.uid}.`
          : `Dev admin active for ${res.uid} in this preview session.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to grant dev admin.');
    } finally {
      setElevating(false);
    }
  };

  const handleMarkConfirming = async (callId: string) => {
    setBusyId(callId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      await api.consoleMarkCallConfirming(callId, idToken);
      setStatusMsg('Call marked as confirming.');
      await loadCalls(filter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update call status.');
    } finally {
      setBusyId(null);
    }
  };

  const openScheduleDrawer = (call: CallRequestRecord) => {
    setSchedulingId(call.id);
    setCompletingId(null);
    setCancellingId(null);
    setIstDateTime(defaultIstDatetimeLocal());
    setMeetLink(call.meetLink || 'https://meet.google.com/');
    setGuideName(call.guideName || 'Tvisha R.');
  };

  const handleScheduleSubmit = async (callId: string) => {
    const utcIso = istLocalToUtcIso(istDateTime);
    if (!utcIso) {
      setErrorMsg('Pick a valid date and time in IST.');
      return;
    }
    if (!isSafeHttpsUrl(meetLink)) {
      setErrorMsg('Meet link must be a valid https:// URL.');
      return;
    }
    if (!guideName.trim()) {
      setErrorMsg('Please enter the guide name.');
      return;
    }

    setBusyId(callId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      await api.consoleScheduleCall(
        callId,
        {
          scheduledAt: utcIso,
          meetLink: meetLink.trim(),
          guideName: guideName.trim(),
        },
        idToken
      );
      setSchedulingId(null);
      setStatusMsg('Call scheduled and WhatsApp confirmation added to queue.');
      await loadCalls(filter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to schedule call.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteSubmit = async (callId: string) => {
    if (!nextStepText.trim()) {
      setErrorMsg('Please enter the guide next step before completing.');
      return;
    }
    setBusyId(callId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      await api.consoleCompleteCall(callId, nextStepText.trim(), idToken);
      setCompletingId(null);
      setNextStepText('');
      setStatusMsg('Call marked completed and WhatsApp next-step message queued.');
      await loadCalls(filter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete call.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSubmit = async (callId: string) => {
    setBusyId(callId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      await api.consoleCancelCall(callId, cancelReason.trim() || undefined, idToken);
      setCancellingId(null);
      setCancelReason('');
      setStatusMsg('Call request cancelled.');
      await loadCalls(filter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel call.');
    } finally {
      setBusyId(null);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FBF7F0] text-[#1C1F4D] flex items-center justify-center p-6">
        <p className="text-sm text-[#6B6D88]">Loading Calls Console…</p>
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div className="min-h-screen bg-[#FBF7F0] text-[#1C1F4D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#EAE4D7] p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Guide Calls Console</h1>
          <p className="text-sm text-[#6B6D88] mt-2 leading-relaxed">
            This console requires a <code>guide</code> or <code>admin</code> role.
          </p>
          <a
            href="/"
            className="inline-block mt-4 px-4 py-2 rounded-xl bg-[#1C1F4D] text-white text-sm font-medium"
          >
            Back to Divtara
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FBF7F0] text-[#1C1F4D]">
      <header className="sticky top-0 z-20 bg-[#1C1F4D] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-[#F2A93B] font-semibold">
            Divtara · Ops Console
          </div>
          <h1 className="text-lg font-semibold">Guide Call Requests</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {isDev && (
            <button
              type="button"
              disabled={elevating}
              onClick={handleGrantDevAdmin}
              className="px-3 py-1.5 rounded-lg bg-[#F2A93B] text-[#1C1F4D] font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {elevating ? 'Granting…' : 'Make test user Admin (dev)'}
            </button>
          )}
          <a href="/console/review" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            Pack Review
          </a>
          <a
            href="/console/whatsapp"
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20"
          >
            WhatsApp Queue
          </a>
          <a href="/admin/content" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            Content Admin
          </a>
          <a href="/" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            App Home
          </a>
        </div>
      </header>

      <div className="max-w-6xl mx-auto p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex flex-wrap gap-2">
            {FILTER_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition ${
                  filter === t.key
                    ? 'bg-[#1C1F4D] text-white border-[#1C1F4D]'
                    : 'bg-white text-[#1C1F4D] border-[#E5DEC9] hover:border-[#1C1F4D]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadCalls(filter)}
            className="px-3.5 py-2 rounded-xl text-sm font-medium bg-white border border-[#E5DEC9] hover:border-[#1C1F4D]"
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {statusMsg && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-[#EAF5EE] border border-[#BFE2CB] text-[#1E6B3E] text-sm">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-[#FDF0EE] border border-[#F3C5BD] text-[#9A2E20] text-sm">
            {errorMsg}
          </div>
        )}

        {calls.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#EAE4D7] p-8 text-center text-sm text-[#6B6D88]">
            No call requests in <b>{FILTER_TABS.find((t) => t.key === filter)?.label ?? filter}</b>{' '}
            right now.
          </div>
        ) : (
          <div className="space-y-4">
            {calls.map((c) => {
              const isBusy = busyId === c.id;
              return (
                <section
                  key={c.id}
                  className="bg-white rounded-2xl border border-[#EAE4D7] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold">{c.userName || 'Divtara user'}</h2>
                        <span className="text-xs font-mono text-[#6B6D88]">
                          {c.userPhone || 'No phone on file'}
                        </span>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-md font-semibold ${statusBadgeStyle(
                            c.status
                          )}`}
                        >
                          {c.status}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-md bg-[#F5F2EA] text-[#1C1F4D]">
                          {c.language}
                        </span>
                      </div>
                      <div className="text-xs text-[#6B6D88] mt-1">
                        Request <code>{c.id}</code> · Created {formatIstDateTime(c.createdAt)}
                        {c.packId && (
                          <>
                            {' · '}
                            <a
                              href={`/console/review?packId=${encodeURIComponent(c.packId)}`}
                              className="text-[#1C1F4D] font-semibold underline hover:opacity-75"
                            >
                              View Clarity Pack ({c.packId.slice(0, 12)})
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                    <div className="p-3 rounded-xl bg-[#FBF7F0] border border-[#EFE9DB]">
                      <div className="text-xs font-semibold uppercase text-[#6B6D88]">
                        Preferred windows
                      </div>
                      <ul className="mt-1 space-y-0.5 text-sm">
                        {c.windows.map((w, idx) => (
                          <li key={`${w.date}-${w.slot}-${idx}`}>
                            {w.date} · <b>{w.slot}</b>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FBF7F0] border border-[#EFE9DB]">
                      <div className="text-xs font-semibold uppercase text-[#6B6D88]">
                        User’s question
                      </div>
                      <p className="mt-1 text-sm text-[#1C1F4D]">{c.question}</p>
                    </div>
                  </div>

                  {c.scheduledAt && (
                    <div className="p-3 rounded-xl bg-[#EAF5EE] border border-[#BFE2CB] text-sm text-[#1E6B3E] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <b>Scheduled:</b> {formatIstDateTime(c.scheduledAt)} · Guide:{' '}
                        <b>{c.guideName || 'Guide'}</b>
                      </div>
                      {c.meetLink && isSafeHttpsUrl(c.meetLink) && (
                        <a
                          href={c.meetLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold underline"
                        >
                          Open Meet link
                        </a>
                      )}
                    </div>
                  )}

                  {c.nextStep && (
                    <div className="p-3 rounded-xl bg-[#E6EFFC] border border-[#C5D8F6] text-sm text-[#1D4E89]">
                      <b>Saved next step:</b> {c.nextStep}
                    </div>
                  )}

                  {c.cancelReason && (
                    <div className="p-3 rounded-xl bg-[#FDF0EE] border border-[#F3C5BD] text-xs text-[#9A2E20]">
                      <b>Cancel note:</b> {c.cancelReason}
                    </div>
                  )}

                  {/* Action Buttons */}
                  {c.status !== 'completed' && c.status !== 'cancelled' && (
                    <div className="pt-2 border-t border-[#EFE9DB] flex flex-wrap gap-2">
                      {c.status === 'requested' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMarkConfirming(c.id)}
                          className="px-3.5 py-2 rounded-xl border border-[#1C1F4D] text-[#1C1F4D] text-xs font-semibold hover:bg-[#F5F2EA] disabled:opacity-50"
                        >
                          Mark confirming
                        </button>
                      )}

                      {(c.status === 'requested' || c.status === 'confirming') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openScheduleDrawer(c)}
                          className="px-4 py-2 rounded-xl bg-[#1E6B3E] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                        >
                          Schedule call
                        </button>
                      )}

                      {c.status === 'scheduled' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setCompletingId(c.id);
                            setSchedulingId(null);
                            setCancellingId(null);
                            setNextStepText(c.nextStep || '');
                          }}
                          className="px-4 py-2 rounded-xl bg-[#1C1F4D] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                        >
                          Mark completed
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setCancellingId(c.id);
                          setSchedulingId(null);
                          setCompletingId(null);
                          setCancelReason('');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#FDF0EE] border border-[#F3C5BD] text-[#9A2E20] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* Inline Schedule Form */}
                  {schedulingId === c.id && (
                    <div className="p-4 rounded-xl bg-[#FBF7F0] border border-[#DFD8C8] space-y-3">
                      <div className="text-xs font-semibold uppercase text-[#6B6D88]">
                        Confirm schedule (IST · Asia/Kolkata)
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#5B5F7A] mb-1">
                            Date &amp; time (IST)
                          </label>
                          <input
                            type="datetime-local"
                            value={istDateTime}
                            onChange={(e) => setIstDateTime(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-[#DFD8C8] bg-white text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#5B5F7A] mb-1">
                            Google Meet / call link (https://)
                          </label>
                          <input
                            type="url"
                            value={meetLink}
                            onChange={(e) => setMeetLink(e.target.value)}
                            placeholder="https://meet.google.com/abc-defg-hij"
                            className="w-full px-3 py-2 rounded-xl border border-[#DFD8C8] bg-white text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#5B5F7A] mb-1">
                            Guide name
                          </label>
                          <input
                            type="text"
                            value={guideName}
                            onChange={(e) => setGuideName(e.target.value)}
                            placeholder="Tvisha R."
                            className="w-full px-3 py-2 rounded-xl border border-[#DFD8C8] bg-white text-sm"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleScheduleSubmit(c.id)}
                          className="px-4 py-2 rounded-xl bg-[#1E6B3E] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {isBusy ? 'Saving…' : 'Confirm & queue WhatsApp'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSchedulingId(null)}
                          className="px-3.5 py-2 rounded-xl border border-[#DFD8C8] bg-white text-xs font-medium"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Complete Form */}
                  {completingId === c.id && (
                    <div className="p-4 rounded-xl bg-[#FBF7F0] border border-[#DFD8C8] space-y-3">
                      <div className="text-xs font-semibold uppercase text-[#6B6D88]">
                        Save guide’s next step (shown in user’s Guide tab &amp; queued on WhatsApp)
                      </div>
                      <textarea
                        rows={3}
                        value={nextStepText}
                        onChange={(e) => setNextStepText(e.target.value)}
                        placeholder="Write one clear, calm next step for the next 7 days…"
                        className="w-full px-3 py-2 rounded-xl border border-[#DFD8C8] bg-white text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleCompleteSubmit(c.id)}
                          className="px-4 py-2 rounded-xl bg-[#1C1F4D] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {isBusy ? 'Saving…' : 'Complete call & queue WhatsApp'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCompletingId(null)}
                          className="px-3.5 py-2 rounded-xl border border-[#DFD8C8] bg-white text-xs font-medium"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Cancel Form */}
                  {cancellingId === c.id && (
                    <div className="p-4 rounded-xl bg-[#FDF0EE] border border-[#F3C5BD] space-y-3">
                      <div className="text-xs font-semibold uppercase text-[#9A2E20]">
                        Cancel this call request
                      </div>
                      <input
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Optional reason shown to user…"
                        className="w-full px-3 py-2 rounded-xl border border-[#F3C5BD] bg-white text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleCancelSubmit(c.id)}
                          className="px-4 py-2 rounded-xl bg-[#9A2E20] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {isBusy ? 'Cancelling…' : 'Confirm cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancellingId(null)}
                          className="px-3.5 py-2 rounded-xl border border-[#F3C5BD] bg-white text-xs font-medium"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
