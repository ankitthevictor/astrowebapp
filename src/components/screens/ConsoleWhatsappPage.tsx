import React, {useCallback, useEffect, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {api} from '../../lib/api';
import {auth} from '../../lib/firebase';
import {formatIstDateTime} from '../../lib/ics';
import type {WaQueueItem, WaQueueStatus, WaTriggerKey} from '../../types/ops';

const ADMIN_EMAIL = 'ankit.iitv@gmail.com';

const STATUS_TABS: {key: WaQueueStatus | 'all'; label: string}[] = [
  {key: 'pending', label: 'Pending'},
  {key: 'sent', label: 'Sent'},
  {key: 'skipped', label: 'Skipped'},
  {key: 'all', label: 'All'},
];

const TRIGGER_LABELS: Record<WaTriggerKey, string> = {
  plan_released: 'Plan released',
  call_scheduled: 'Call scheduled',
  call_reminder: 'Call reminder (2h)',
  next_step_saved: 'Next step saved',
  checkin_day_7: 'Day 7 check-in',
  checkin_day_30: 'Day 30 check-in',
};

export const ConsoleWhatsappPage: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hasRole, setHasRole] = useState(false);

  const [statusFilter, setStatusFilter] = useState<WaQueueStatus | 'all'>('pending');
  const [items, setItems] = useState<WaQueueItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const loadItems = useCallback(
    async (filter: WaQueueStatus | 'all') => {
      if (!canAccess) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const idToken = user ? await user.getIdToken() : null;
        const res = await api.consoleListWhatsapp(filter, idToken);
        setItems(res.items);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load WhatsApp queue.');
      } finally {
        setLoading(false);
      }
    },
    [canAccess, user]
  );

  useEffect(() => {
    if (authReady && canAccess) {
      void loadItems(statusFilter);
    }
  }, [authReady, canAccess, statusFilter, loadItems]);

  const handleMarkSent = async (itemId: string) => {
    setBusyId(itemId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      await api.consoleMarkWhatsappSent(itemId, idToken);
      setStatusMsg('Marked as sent.');
      await loadItems(statusFilter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to mark item as sent.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSkip = async (itemId: string) => {
    setBusyId(itemId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      await api.consoleSkipWhatsapp(itemId, idToken);
      setStatusMsg('Item skipped.');
      await loadItems(statusFilter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to skip item.');
    } finally {
      setBusyId(null);
    }
  };

  const handleScanDue = async () => {
    setScanning(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      const res = await api.consoleScanDueWhatsapp(idToken);
      const s = res.summary;
      setStatusMsg(
        `Scanned ${s.checkedCalls} scheduled calls and ${s.checkedReleasedPacks} released packs · Queued ${s.enqueuedCallReminders} reminders, ${s.enqueuedDay7CheckIns} day-7, and ${s.enqueuedDay30CheckIns} day-30 check-ins.`
      );
      await loadItems(statusFilter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to scan due messages.');
    } finally {
      setScanning(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FBF7F0] text-[#1C1F4D] flex items-center justify-center p-6">
        <p className="text-sm text-[#6B6D88]">Loading WhatsApp Queue…</p>
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div className="min-h-screen bg-[#FBF7F0] text-[#1C1F4D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#EAE4D7] p-6 shadow-sm">
          <h1 className="text-xl font-semibold">WhatsApp Ops Queue</h1>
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
          <h1 className="text-lg font-semibold">WhatsApp to Send</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a href="/console/calls" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            Calls Queue
          </a>
          <a href="/console/review" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            Pack Review
          </a>
          <a
            href="/admin/content?col=waTemplates"
            className="px-3 py-1.5 rounded-lg bg-[#F2A93B] text-[#1C1F4D] font-semibold hover:opacity-90"
          >
            Edit templates
          </a>
          <a href="/" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            App Home
          </a>
        </div>
      </header>

      <div className="max-w-6xl mx-auto p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex flex-wrap gap-2">
            {STATUS_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition ${
                  statusFilter === t.key
                    ? 'bg-[#1C1F4D] text-white border-[#1C1F4D]'
                    : 'bg-white text-[#1C1F4D] border-[#E5DEC9] hover:border-[#1C1F4D]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={scanning}
              onClick={() => void handleScanDue()}
              className="px-3.5 py-2 rounded-xl text-sm font-medium bg-[#FFF5DF] border border-[#E6C77E] text-[#7A5000] hover:opacity-90 disabled:opacity-50"
            >
              {scanning ? 'Scanning…' : 'Scan due reminders & check-ins'}
            </button>
            <button
              type="button"
              onClick={() => void loadItems(statusFilter)}
              className="px-3.5 py-2 rounded-xl text-sm font-medium bg-white border border-[#E5DEC9] hover:border-[#1C1F4D]"
            >
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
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

        {items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#EAE4D7] p-8 text-center text-sm text-[#6B6D88]">
            No WhatsApp messages in <b>{statusFilter}</b> right now.
            <div className="mt-2 text-xs">
              Queue items are added automatically when a Clarity Pack is approved, a call is
              scheduled or completed, or when 2h reminders / Day 7 / Day 30 check-ins become due.
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <section
                  key={item.id}
                  className="bg-white rounded-2xl border border-[#EAE4D7] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs px-2.5 py-0.5 rounded-md font-semibold bg-[#FFF5DF] text-[#7A5000]">
                          {TRIGGER_LABELS[item.trigger] ?? item.trigger}
                        </span>
                        <h2 className="text-base font-semibold">
                          {item.recipientName || 'Divtara user'}
                        </h2>
                        <span className="text-xs font-mono text-[#6B6D88]">
                          {item.recipientPhone || '(missing phone)'}
                        </span>
                      </div>
                      <div className="text-xs text-[#6B6D88] mt-1">
                        Queued {formatIstDateTime(item.createdAt)} · Ref <code>{item.refId}</code>
                      </div>
                    </div>

                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-md font-semibold ${
                        item.status === 'sent'
                          ? 'bg-[#EAF5EE] text-[#1E6B3E]'
                          : item.status === 'skipped'
                            ? 'bg-[#F5F2EA] text-[#6B6D88]'
                            : 'bg-[#E6EFFC] text-[#1D4E89]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FBF7F0] border border-[#EFE9DB] text-sm whitespace-pre-wrap leading-relaxed">
                    {item.messageText}
                  </div>

                  {item.status === 'sent' && item.sentAt && (
                    <div className="text-xs text-[#1E6B3E]">
                      Sent at {formatIstDateTime(item.sentAt)}
                      {item.sentBy ? ` by ${item.sentBy}` : ''}
                    </div>
                  )}

                  {item.status === 'skipped' && item.skippedAt && (
                    <div className="text-xs text-[#6B6D88]">
                      Skipped at {formatIstDateTime(item.skippedAt)}
                      {item.skippedBy ? ` by ${item.skippedBy}` : ''}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#EFE9DB] flex flex-wrap items-center gap-2">
                    {item.waMeUrl ? (
                      <a
                        href={item.waMeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-xl bg-[#1E6B3E] text-white text-xs font-semibold hover:opacity-90"
                      >
                        Open WhatsApp
                      </a>
                    ) : (
                      <span className="text-xs text-[#9A2E20]">
                        No valid phone number to build wa.me link
                      </span>
                    )}

                    {item.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMarkSent(item.id)}
                          className="px-4 py-2 rounded-xl bg-[#1C1F4D] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                        >
                          {isBusy ? 'Saving…' : 'Mark sent'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSkip(item.id)}
                          className="px-3.5 py-2 rounded-xl border border-[#DFD8C8] text-[#5B5F7A] text-xs font-semibold hover:bg-[#F5F2EA] disabled:opacity-50"
                        >
                          Skip
                        </button>
                      </>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
