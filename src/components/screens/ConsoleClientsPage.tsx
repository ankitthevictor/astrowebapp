import React, {useCallback, useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {api} from '../../lib/api';
import {formatIstDateTime} from '../../lib/ics';
import type {ClientDetailResponse, ClientListItem} from '../../types/console';
import {ConsoleLayout} from '../console/ConsoleLayout';

interface ConsoleClientsInnerProps {
  user: User | null;
  initialUid: string | null;
}

const ConsoleClientsInner: React.FC<ConsoleClientsInnerProps> = ({user, initialUid}) => {
  const [query, setQuery] = useState('');
  const [clients, setClients] = useState<ClientListItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedUid, setSelectedUid] = useState<string | null>(initialUid);

  const [detail, setDetail] = useState<ClientDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Private guide notes
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSavedMsg, setNoteSavedMsg] = useState<string | null>(null);

  // Refund request placeholder
  const [refundOrderId, setRefundOrderId] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [recordingRefund, setRecordingRefund] = useState(false);
  const [refundMsg, setRefundMsg] = useState<string | null>(null);

  const loadClients = useCallback(
    async (searchText: string) => {
      setLoadingList(true);
      setErrorMsg(null);
      try {
        const idToken = user ? await user.getIdToken() : null;
        const res = await api.consoleSearchClients(searchText, idToken);
        setClients(res.clients);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load clients.');
      } finally {
        setLoadingList(false);
      }
    },
    [user]
  );

  const loadDetail = useCallback(
    async (uid: string) => {
      setLoadingDetail(true);
      setErrorMsg(null);
      setNoteSavedMsg(null);
      setRefundMsg(null);
      try {
        const idToken = user ? await user.getIdToken() : null;
        const res = await api.consoleGetClient(uid, idToken);
        setDetail(res);
        setNoteDraft(res.guideNote?.note ?? '');
        setRefundOrderId(res.orders[0]?.id ?? '');
      } catch (err) {
        setDetail(null);
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load client details.');
      } finally {
        setLoadingDetail(false);
      }
    },
    [user]
  );

  useEffect(() => {
    void loadClients('');
  }, [loadClients]);

  useEffect(() => {
    if (selectedUid) {
      void loadDetail(selectedUid);
    } else {
      setDetail(null);
    }
  }, [selectedUid, loadDetail]);

  const handleSelectClient = (uid: string) => {
    setSelectedUid(uid);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/console/clients/${encodeURIComponent(uid)}`);
    }
  };

  const handleBackToList = () => {
    setSelectedUid(null);
    setDetail(null);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/console/clients');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadClients(query);
  };

  const handleSaveNote = async () => {
    if (!selectedUid) return;
    setSavingNote(true);
    setNoteSavedMsg(null);
    setErrorMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      const res = await api.consoleSaveGuideNote(selectedUid, noteDraft, idToken);
      setDetail((prev) => (prev ? {...prev, guideNote: res.record} : prev));
      setNoteSavedMsg('Private guide note saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save guide note.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleMarkRefund = async () => {
    if (!selectedUid) return;
    setRecordingRefund(true);
    setRefundMsg(null);
    setErrorMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      const res = await api.consoleCreateRefundRequest(
        selectedUid,
        {
          orderId: refundOrderId || null,
          reason: refundReason.trim() || 'Marked refund requested from console',
        },
        idToken
      );
      setDetail((prev) =>
        prev
          ? {...prev, refundRequests: [res.record, ...prev.refundRequests]}
          : prev
      );
      setRefundReason('');
      setRefundMsg('Refund request recorded (no payment action triggered).');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record refund request.');
    } finally {
      setRecordingRefund(false);
    }
  };

  if (selectedUid) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBackToList}
            className="text-sm font-medium text-[#7A5B2B] hover:underline"
          >
            ← All clients
          </button>
          <button
            type="button"
            onClick={() => void loadDetail(selectedUid)}
            className="text-xs font-medium px-3 py-1.5 rounded-lg border border-[#DCD2C0] bg-white hover:bg-[#F5EFE6]"
          >
            Refresh
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        {loadingDetail && !detail ? (
          <div className="p-8 text-center text-sm text-[#6B6258] bg-white rounded-2xl border border-[#E5DCCB]">
            Loading client record…
          </div>
        ) : detail ? (
          <>
            {/* Profile & Chart Summary Chips */}
            <section className="bg-white border border-[#E5DCCB] rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-[#1B1917]">{detail.profile.name}</h2>
                  <p className="text-sm text-[#5A5248] mt-0.5">
                    {detail.profile.phone || 'Phone not on file'} · {detail.profile.city}
                  </p>
                  <p className="text-xs text-[#8A8075] mt-1 font-mono">UID: {detail.profile.uid}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#F4EFE6] text-[#4E463D]">
                    Situation: {detail.profile.situationLabel}
                  </span>
                  <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#EFE8DA] text-[#6E4D1E] tabular-nums">
                    Streak: {detail.streak}d
                  </span>
                  <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#F4EFE6] text-[#4E463D]">
                    Consent:{' '}
                    {detail.profile.consentDate
                      ? formatIstDateTime(detail.profile.consentDate)
                      : 'Pending'}
                  </span>
                </div>
              </div>

              {detail.profile.contextChips.length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8075] mb-1.5">
                    Context
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.profile.contextChips.map((chip, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-[#FAF6F0] border border-[#E5DCCB] text-xs text-[#3F3932]"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {detail.profile.userNote && (
                <div className="mt-3 p-3 rounded-xl bg-[#FAF6F0] border border-[#EAE2D3] text-xs text-[#4E463D]">
                  <span className="font-semibold">Member note:</span> {detail.profile.userNote}
                </div>
              )}

              {detail.chartSummaryChips.length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8075] mb-1.5">
                    Chart summary (plain words)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {detail.chartSummaryChips.map((chip, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-full bg-[#1B1917] text-white text-xs font-medium"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Private Guide Notes + Refunds Placeholder */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="bg-white border border-[#E5DCCB] rounded-2xl p-5">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-[#1B1917]">
                    Private guide notes
                  </h3>
                  <span className="text-[11px] text-[#8A8075]">Guide/admin only</span>
                </div>
                <textarea
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="Add private context for future reviews or calls (never visible to the client)…"
                  className="w-full rounded-xl border border-[#DDD3C1] bg-[#FCFBF8] p-3 text-sm text-[#1B1917] focus:outline-none focus:border-[#B47B34]"
                />
                <div className="flex items-center justify-between mt-3">
                  <span className="text-[11px] text-[#8A8075]">
                    {detail.guideNote?.updatedAt
                      ? `Updated ${formatIstDateTime(detail.guideNote.updatedAt)} by ${detail.guideNote.updatedBy}`
                      : 'Not saved yet'}
                  </span>
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={() => void handleSaveNote()}
                    className="px-4 py-1.5 rounded-xl bg-[#1B1917] text-white text-xs font-medium disabled:opacity-50"
                  >
                    {savingNote ? 'Saving…' : 'Save note'}
                  </button>
                </div>
                {noteSavedMsg && (
                  <p className="text-xs text-emerald-700 mt-2">{noteSavedMsg}</p>
                )}
              </section>

              <section className="bg-white border border-[#E5DCCB] rounded-2xl p-5">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-[#1B1917]">
                    Refunds (manual placeholder)
                  </h3>
                  <span className="text-[11px] text-[#8A8075]">Records only · no payout</span>
                </div>
                <div className="space-y-2.5">
                  {detail.orders.length > 0 && (
                    <select
                      value={refundOrderId}
                      onChange={(e) => setRefundOrderId(e.target.value)}
                      className="w-full rounded-xl border border-[#DDD3C1] bg-[#FCFBF8] px-3 py-2 text-xs text-[#1B1917]"
                    >
                      <option value="">No specific order linked</option>
                      {detail.orders.map((ord) => (
                        <option key={ord.id} value={ord.id}>
                          {ord.id} · {ord.product} · ₹{ord.amount} ({ord.mode})
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    maxLength={400}
                    placeholder="Optional reason (e.g. client asked to cancel)…"
                    className="w-full rounded-xl border border-[#DDD3C1] bg-[#FCFBF8] px-3 py-2 text-xs text-[#1B1917]"
                  />
                  <button
                    type="button"
                    disabled={recordingRefund}
                    onClick={() => void handleMarkRefund()}
                    className="px-4 py-2 rounded-xl border border-[#B47B34] text-[#8A5F24] hover:bg-[#FAF3E6] text-xs font-semibold disabled:opacity-50"
                  >
                    {recordingRefund ? 'Recording…' : 'Mark refund requested'}
                  </button>
                  {refundMsg && <p className="text-xs text-emerald-700">{refundMsg}</p>}
                </div>

                {detail.refundRequests.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-[#EFE8DA] space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8075]">
                      Recorded refund requests ({detail.refundRequests.length})
                    </p>
                    {detail.refundRequests.map((ref) => (
                      <div
                        key={ref.id}
                        className="text-xs p-2.5 rounded-xl bg-[#FAF6F0] border border-[#EAE2D3]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-[#1B1917]">{ref.reason}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            {ref.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#786E62] mt-0.5">
                          {ref.orderId ? `Order ${ref.orderId} · ` : ''}
                          {formatIstDateTime(ref.createdAt)} · by {ref.recordedBy}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Clarity Packs */}
            <section className="bg-white border border-[#E5DCCB] rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-[#1B1917] mb-3">
                Clarity Packs ({detail.packs.length})
              </h3>
              {detail.packs.length === 0 ? (
                <p className="text-xs text-[#786E62]">No Clarity Packs yet.</p>
              ) : (
                <div className="space-y-3">
                  {detail.packs.map(({pack, completedSteps, totalSteps, completionPct}) => (
                    <div
                      key={pack.id}
                      className="p-4 rounded-xl bg-[#FAF6F0] border border-[#EAE2D3] flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[#1B1917]">
                            {pack.plan.headline}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#DDD3C1] text-[#5A5248]">
                            {pack.status}
                          </span>
                        </div>
                        <p className="text-xs text-[#6B6258] mt-1">
                          {pack.situationLabel} · {pack.userStatus} · Created{' '}
                          {formatIstDateTime(pack.createdAt)}
                        </p>
                      </div>
                      <div className="w-44">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-[#5A5248]">Steps completed</span>
                          <span className="font-semibold tabular-nums">
                            {completedSteps}/{totalSteps} ({completionPct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#E6DDD0] overflow-hidden">
                          <div
                            className="h-full bg-[#B47B34] rounded-full"
                            style={{width: `${completionPct}%`}}
                          />
                        </div>
                        <a
                          href={`/console/review?packId=${encodeURIComponent(pack.id)}`}
                          className="text-[11px] font-medium text-[#8A5F24] hover:underline mt-1.5 inline-block"
                        >
                          Open in review queue →
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Moods (Last 14 Days) & Orders */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="bg-white border border-[#E5DCCB] rounded-2xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-[#1B1917]">
                    Moods (last 14 days)
                  </h3>
                  <span className="text-xs font-medium text-[#8A5F24] tabular-nums">
                    Current streak: {detail.streak} days
                  </span>
                </div>
                {detail.moodsLast14Days.length === 0 ? (
                  <p className="text-xs text-[#786E62]">No mood check-ins in the last 14 days.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {detail.moodsLast14Days.map((m) => (
                      <div
                        key={m.id}
                        className="px-3 py-1.5 rounded-xl bg-[#FAF6F0] border border-[#EAE2D3] text-xs"
                      >
                        <span className="font-semibold text-[#1B1917]">{m.mood}</span>
                        <span className="text-[#786E62] ml-1.5 tabular-nums">{m.dateIst}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-white border border-[#E5DCCB] rounded-2xl p-5">
                <h3 className="text-sm font-semibold text-[#1B1917] mb-3">
                  Orders ({detail.orders.length})
                </h3>
                {detail.orders.length === 0 ? (
                  <p className="text-xs text-[#786E62]">No orders recorded.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-3 rounded-xl bg-[#FAF6F0] border border-[#EAE2D3] flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#1B1917]">{ord.product}</span>
                            {ord.mode === 'TEST' && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-semibold text-[10px]">
                                TEST
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#786E62] mt-0.5">
                            {ord.id} · {formatIstDateTime(ord.createdAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold tabular-nums text-[#1B1917]">₹{ord.amount}</p>
                          <p className="text-[11px] text-[#786E62]">{ord.status}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Call Requests */}
            <section className="bg-white border border-[#E5DCCB] rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-[#1B1917] mb-3">
                Call requests ({detail.callRequests.length})
              </h3>
              {detail.callRequests.length === 0 ? (
                <p className="text-xs text-[#786E62]">No guide call requests.</p>
              ) : (
                <div className="space-y-2.5">
                  {detail.callRequests.map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 rounded-xl bg-[#FAF6F0] border border-[#EAE2D3] text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-semibold text-[#1B1917]">
                          {c.language} · {c.status}
                        </span>
                        <span className="text-[#786E62]">
                          {c.scheduledAt
                            ? `Scheduled: ${formatIstDateTime(c.scheduledAt)} IST`
                            : `Requested ${formatIstDateTime(c.createdAt)}`}
                        </span>
                      </div>
                      <p className="text-[#3F3932] mt-1">“{c.question}”</p>
                      {c.nextStep && (
                        <p className="text-emerald-800 mt-1">
                          <span className="font-semibold">Next step:</span> {c.nextStep}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Asks History (Redirects Flagged) */}
            <section className="bg-white border border-[#E5DCCB] rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-[#1B1917] mb-3">
                Ask Divtara history ({detail.asks.length})
              </h3>
              {detail.asks.length === 0 ? (
                <p className="text-xs text-[#786E62]">No questions asked yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {detail.asks.map((ask) => (
                    <div
                      key={ask.id}
                      className={`p-3.5 rounded-xl border text-xs ${
                        ask.offTopic
                          ? 'bg-rose-50/70 border-rose-200'
                          : 'bg-[#FAF6F0] border-[#EAE2D3]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-semibold text-[#1B1917]">{ask.question}</span>
                        <div className="flex items-center gap-1.5">
                          {ask.offTopic ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold text-[11px]">
                              REDIRECTED · {ask.offTopicReason}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-white border border-[#DDD3C1] text-[#5A5248] text-[11px]">
                              {ask.topic}
                            </span>
                          )}
                          <span className="text-[11px] text-[#786E62] tabular-nums">
                            {ask.dateIst}
                          </span>
                        </div>
                      </div>
                      {ask.offTopic && ask.redirectMessage && (
                        <p className="text-rose-900 mt-1.5">{ask.redirectMessage}</p>
                      )}
                      {ask.answer && (
                        <p className="text-[#4E463D] mt-1.5">{ask.answer.whatIsHappening}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* WhatsApp Items */}
            <section className="bg-white border border-[#E5DCCB] rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-[#1B1917] mb-3">
                WhatsApp queue items ({detail.waItems.length})
              </h3>
              {detail.waItems.length === 0 ? (
                <p className="text-xs text-[#786E62]">No WhatsApp messages queued for this client.</p>
              ) : (
                <div className="space-y-2">
                  {detail.waItems.map((w) => (
                    <div
                      key={w.id}
                      className="p-3 rounded-xl bg-[#FAF6F0] border border-[#EAE2D3] text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#1B1917]">{w.trigger}</span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#DDD3C1] text-[11px]">
                          {w.status}
                        </span>
                      </div>
                      <p className="text-[#4E463D] mt-1">{w.messageText}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          <div className="p-8 text-center text-sm text-[#6B6258] bg-white rounded-2xl border border-[#E5DCCB]">
            Client not found.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <form onSubmit={handleSearchSubmit} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by client name, phone number, city, or UID…"
          className="flex-1 min-w-[240px] rounded-xl border border-[#DDD3C1] bg-white px-4 py-2.5 text-sm text-[#1B1917] focus:outline-none focus:border-[#B47B34]"
        />
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-[#1B1917] text-white text-sm font-medium"
        >
          Search
        </button>
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              void loadClients('');
            }}
            className="px-4 py-2.5 rounded-xl border border-[#DDD3C1] bg-white text-sm text-[#5A5248]"
          >
            Clear
          </button>
        )}
      </form>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      <div className="bg-white border border-[#E5DCCB] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F6F1E8] border-b border-[#E5DCCB] text-xs uppercase tracking-wider text-[#6B6258]">
              <tr>
                <th className="px-4 py-3 font-semibold">Client</th>
                <th className="px-4 py-3 font-semibold">Situation</th>
                <th className="px-4 py-3 font-semibold">Packs</th>
                <th className="px-4 py-3 font-semibold">Calls</th>
                <th className="px-4 py-3 font-semibold">Streak</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE8DA]">
              {loadingList ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#786E62]">
                    Loading clients…
                  </td>
                </tr>
              ) : clients.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#786E62]">
                    No clients matched your search yet.
                  </td>
                </tr>
              ) : (
                clients.map((c) => (
                  <tr key={c.uid} className="hover:bg-[#FAF6F0]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1B1917]">{c.name}</p>
                      <p className="text-xs text-[#786E62]">
                        {c.phone || c.uid.slice(0, 12)}
                        {c.city ? ` · ${c.city}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4E463D]">{c.situationLabel}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">
                      {c.packsCount}
                      {c.latestPackStatus ? ` (${c.latestPackStatus})` : ''}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">{c.callsCount}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{c.streak}d</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSelectClient(c.uid)}
                        className="px-3 py-1.5 rounded-lg bg-[#1B1917] text-white text-xs font-medium"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface ConsoleClientsPageProps {
  initialUid?: string | null;
}

export const ConsoleClientsPage: React.FC<ConsoleClientsPageProps> = ({initialUid = null}) => {
  return (
    <ConsoleLayout
      activeNav="clients"
      title="Clients"
      subtitle="Search members, review history, save private guide notes, and record refund requests."
    >
      {({user}) => <ConsoleClientsInner user={user} initialUid={initialUid} />}
    </ConsoleLayout>
  );
};
