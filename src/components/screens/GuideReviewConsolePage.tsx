import React, {useCallback, useEffect, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {api} from '../../lib/api';
import {auth} from '../../lib/firebase';
import type {ClarityPackRecord, PackPlanContent, PackStatus} from '../../types/pack';

const ADMIN_EMAIL = 'ankit.iitv@gmail.com';
const STATUS_TABS: {key: PackStatus | 'all'; label: string}[] = [
  {key: 'in_review', label: 'In review'},
  {key: 'changes_requested', label: 'Sent back'},
  {key: 'released', label: 'Released'},
  {key: 'all', label: 'All'},
];

export const GuideReviewConsolePage: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hasRole, setHasRole] = useState(false);

  const initialPackId =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('packId')
      : null;

  const [statusFilter, setStatusFilter] = useState<PackStatus | 'all'>(
    initialPackId ? 'all' : 'in_review'
  );
  const [packs, setPacks] = useState<ClarityPackRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initialPackId);

  // Editable draft state for the selected pack
  const [draftPlan, setDraftPlan] = useState<PackPlanContent | null>(null);
  const [guideNotes, setGuideNotes] = useState('');
  const [sendBackReason, setSendBackReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elevating, setElevating] = useState(false);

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

  const loadPacks = useCallback(
    async (filter: PackStatus | 'all') => {
      if (!canAccess) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const idToken = user ? await user.getIdToken() : null;
        const res = await api.consoleListPacks(filter, idToken);
        setPacks(res.packs);
        if (res.packs.length > 0) {
          setSelectedId((prev) =>
            prev && res.packs.some((p) => p.id === prev) ? prev : res.packs[0].id
          );
        } else {
          setSelectedId(null);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load packs.');
      } finally {
        setLoading(false);
      }
    },
    [canAccess, user]
  );

  useEffect(() => {
    if (authReady && canAccess) {
      void loadPacks(statusFilter);
    }
  }, [authReady, canAccess, statusFilter, loadPacks]);

  const selectedPack = packs.find((p) => p.id === selectedId) ?? null;

  useEffect(() => {
    if (selectedPack) {
      setDraftPlan(JSON.parse(JSON.stringify(selectedPack.plan)) as PackPlanContent);
      setGuideNotes(selectedPack.guideNotes ?? '');
      setSendBackReason(selectedPack.reviewFeedback ?? '');
      setStatusMsg(null);
      setErrorMsg(null);
    } else {
      setDraftPlan(null);
      setGuideNotes('');
      setSendBackReason('');
    }
  }, [selectedPack?.id, selectedPack?.updatedAt]);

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
          : `Dev admin active for ${res.uid} in this preview session${res.iamNote ? ` (${res.iamNote})` : ''}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to grant dev admin.');
    } finally {
      setElevating(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!selectedPack || !draftPlan) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      const res = await api.consoleSavePackEdits(
        selectedPack.id,
        {plan: draftPlan, guideNotes},
        idToken
      );
      setPacks((prev) => prev.map((p) => (p.id === res.pack.id ? res.pack : p)));
      setStatusMsg('Draft edits saved and re-checked for safety.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save edits.');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!selectedPack || !draftPlan) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      const res = await api.consoleApprovePack(
        selectedPack.id,
        {plan: draftPlan, guideNotes},
        idToken
      );
      setStatusMsg(
        `Approved and released! User check-in scheduled for ${res.pack.checkInDate}.`
      );
      await loadPacks(statusFilter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to approve pack.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendBack = async () => {
    if (!selectedPack) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = user ? await user.getIdToken() : null;
      await api.consoleSendBackPack(
        selectedPack.id,
        sendBackReason || 'Needs wording adjustments before release.',
        idToken
      );
      setStatusMsg('Pack sent back (status: changes_requested).');
      await loadPacks(statusFilter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send back pack.');
    } finally {
      setSaving(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FBF7F0] text-[#1C1F4D] flex items-center justify-center p-6">
        <p className="text-sm text-[#6B6D88]">Loading Guide Review Console…</p>
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div className="min-h-screen bg-[#FBF7F0] text-[#1C1F4D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#EAE4D7] p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Guide Review Console</h1>
          <p className="text-sm text-[#6B6D88] mt-2 leading-relaxed">
            This console requires a <code>guide</code> or <code>admin</code> role. Sign in with an
            authorized account or run the admin seed script.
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
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-[#1C1F4D] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-[#F2A93B] font-semibold">
            Divtara · Guide Console
          </div>
          <h1 className="text-lg font-semibold">Clarity Pack Review Queue</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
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
          <a href="/console/calls" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            Calls Queue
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
          <a href="/admin/chart" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            Chart Inspector
          </a>
          <a href="/" className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
            App Home
          </a>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-6">
        {/* Status filter tabs & refresh */}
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
          <button
            type="button"
            onClick={() => void loadPacks(statusFilter)}
            className="px-3.5 py-2 rounded-xl text-sm font-medium bg-white border border-[#E5DEC9] hover:border-[#1C1F4D]"
          >
            {loading ? 'Refreshing…' : 'Refresh queue'}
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Queue Panel */}
          <aside className="lg:col-span-4 space-y-3">
            {packs.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#EAE4D7] p-6 text-sm text-[#6B6D88]">
                No Clarity Packs in <b>{statusFilter}</b> right now.
                <div className="mt-2 text-xs">
                  Unlock a Clarity Pack in test mode from the app to see it appear here for review.
                </div>
              </div>
            ) : (
              packs.map((p) => {
                const active = p.id === selectedId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`w-full text-left p-4 rounded-2xl border transition ${
                      active
                        ? 'bg-white border-[#1C1F4D] ring-2 ring-[#1C1F4D]/15'
                        : 'bg-white/80 border-[#EAE4D7] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[#6B6D88]">
                        {p.situationLabel} · {p.userStatus || 'General'}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          p.status === 'released'
                            ? 'bg-[#EAF5EE] text-[#1E6B3E]'
                            : p.status === 'changes_requested'
                              ? 'bg-[#FDF0EE] text-[#9A2E20]'
                              : 'bg-[#FFF5DF] text-[#946200]'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <div className="font-semibold text-sm mt-1.5 line-clamp-2">
                      {p.plan.headline}
                    </div>
                    <div className="flex items-center justify-between mt-2 text-xs text-[#6B6D88]">
                      <span>{p.product === 'clarity_pack_call' ? 'Pack + Call (₹999)' : 'Pack (₹499)'}</span>
                      {p.safetyFlags.length > 0 ? (
                        <span className="text-[#9A2E20] font-semibold">
                          {p.safetyFlags.length} safety flag{p.safetyFlags.length === 1 ? '' : 's'}
                        </span>
                      ) : (
                        <span className="text-[#1E6B3E]">Safety clean</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </aside>

          {/* Right Review & Editor Panel */}
          <main className="lg:col-span-8">
            {!selectedPack || !draftPlan ? (
              <div className="bg-white rounded-2xl border border-[#EAE4D7] p-8 text-center text-sm text-[#6B6D88]">
                Select a Clarity Pack from the queue to inspect grounded notes, check safety flags,
                edit text, and approve or send back.
              </div>
            ) : (
              <div className="space-y-5">
                {/* Header Summary */}
                <section className="bg-white rounded-2xl border border-[#EAE4D7] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-[#6B6D88]">
                        Pack <code>{selectedPack.id}</code> · User <code>{selectedPack.uid}</code>
                      </div>
                      <h2 className="text-lg font-semibold mt-1">
                        {selectedPack.situationLabel} · {selectedPack.userStatus}
                      </h2>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {selectedPack.contextChips.map((chip) => (
                          <span
                            key={chip}
                            className="text-xs px-2.5 py-1 rounded-lg bg-[#F5F2EA] text-[#1C1F4D]"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                      {selectedPack.userNote && (
                        <p className="text-xs text-[#6B6D88] mt-2">
                          <b>User note:</b> {selectedPack.userNote}
                        </p>
                      )}
                    </div>
                    <div className="text-right text-xs text-[#6B6D88] space-y-1">
                      <div>
                        Writer: <b>{selectedPack.writerProvider}</b>
                      </div>
                      <div>
                        Playbook: <code>{selectedPack.playbookId}</code>
                      </div>
                      {selectedPack.checkInDate && (
                        <div className="text-[#1E6B3E] font-medium">
                          Check-in: {selectedPack.checkInDate}
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* Safety Flags */}
                <section
                  className={`rounded-2xl border p-5 ${
                    selectedPack.safetyFlags.length > 0
                      ? 'bg-[#FDF0EE] border-[#F3C5BD]'
                      : 'bg-[#EAF5EE] border-[#BFE2CB]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-sm">
                      Safety Module Check ({selectedPack.safetyFlags.length} flag
                      {selectedPack.safetyFlags.length === 1 ? '' : 's'})
                    </h3>
                    {selectedPack.safetyRewritten && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded bg-white/70">
                        Auto-rewritten once
                      </span>
                    )}
                  </div>
                  {selectedPack.safetyFlags.length === 0 ? (
                    <p className="text-xs text-[#1E6B3E] mt-1">
                      No medical/legal/financial certainty, death, fear words, guarantees, or raw
                      astrology jargon detected.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-xs text-[#9A2E20]">
                      {selectedPack.safetyFlags.map((flag, i) => (
                        <li key={`${flag.field}-${i}`}>
                          <b>[{flag.category}]</b> in <code>{flag.field}</code> — matched “
                          {flag.matchedTerm}” ({flag.snippet})
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Grounded Astro Notes + Seeded Reflection Card */}
                <section className="bg-white rounded-2xl border border-[#EAE4D7] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-sm">
                      Grounded Astro Notes (Internal only — never shown raw to user)
                    </h3>
                    <span className="text-xs text-[#6B6D88]">
                      Dropped: {selectedPack.droppedNotesCount} · Retried:{' '}
                      {selectedPack.astroRetried ? 'yes' : 'no'}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {selectedPack.astroNotes.map((note, idx) => (
                      <div
                        key={`note-${idx}`}
                        className="p-3 rounded-xl bg-[#FBF7F0] border border-[#EFE9DB]"
                      >
                        <div className="text-xs font-semibold text-[#1C1F4D]">{note.theme}</div>
                        <p className="text-sm text-[#1C1F4D] mt-0.5">{note.text}</p>
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {note.factIds.map((id) => (
                            <code
                              key={id}
                              className="text-[11px] px-2 py-0.5 rounded bg-[#EAE4D7] text-[#1C1F4D]"
                            >
                              {id}
                            </code>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-[#EFE9DB]">
                    <div className="text-xs font-semibold text-[#6B6D88] uppercase">
                      Seeded Reflection Card (seed: {selectedPack.tarotCard.seed})
                    </div>
                    <div className="text-sm font-medium mt-1">{selectedPack.tarotCard.card}</div>
                    <div className="text-xs text-[#6B6D88] mt-0.5">
                      {selectedPack.tarotCard.reflection}
                    </div>
                  </div>
                </section>

                {/* Editable User-Facing Plan */}
                <section className="bg-white rounded-2xl border border-[#EAE4D7] p-5 space-y-5">
                  <h3 className="font-semibold text-base">Editable User-Facing Clarity Pack</h3>

                  <div>
                    <label className="block text-xs font-semibold text-[#6B6D88] mb-1">
                      Headline
                    </label>
                    <input
                      type="text"
                      value={draftPlan.headline}
                      onChange={(e) => setDraftPlan({...draftPlan, headline: e.target.value})}
                      className="w-full px-3 py-2 rounded-xl border border-[#DFD8C8] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#6B6D88] mb-1">
                      What is happening (3 lines, real-life facts first)
                    </label>
                    <div className="space-y-2">
                      {draftPlan.whatIsHappening.map((line, i) => (
                        <textarea
                          key={`wh-${i}`}
                          rows={2}
                          value={line}
                          onChange={(e) => {
                            const next = [...draftPlan.whatIsHappening] as [
                              string,
                              string,
                              string,
                            ];
                            next[i] = e.target.value;
                            setDraftPlan({...draftPlan, whatIsHappening: next});
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-[#DFD8C8] text-sm"
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#6B6D88] mb-2">
                      3 Options with trade-offs
                    </label>
                    <div className="space-y-3">
                      {draftPlan.options.map((opt, i) => (
                        <div
                          key={`opt-ed-${i}`}
                          className="p-3.5 rounded-xl bg-[#FBF7F0] border border-[#EFE9DB] space-y-2"
                        >
                          <input
                            type="text"
                            value={opt.title}
                            onChange={(e) => {
                              const next = [...draftPlan.options] as PackPlanContent['options'];
                              next[i] = {...opt, title: e.target.value};
                              setDraftPlan({...draftPlan, options: next});
                            }}
                            placeholder={`Option ${i + 1} title`}
                            className="w-full px-3 py-1.5 rounded-lg border border-[#DFD8C8] bg-white text-sm font-medium"
                          />
                          <textarea
                            rows={2}
                            value={opt.summary}
                            onChange={(e) => {
                              const next = [...draftPlan.options] as PackPlanContent['options'];
                              next[i] = {...opt, summary: e.target.value};
                              setDraftPlan({...draftPlan, options: next});
                            }}
                            placeholder="Summary"
                            className="w-full px-3 py-1.5 rounded-lg border border-[#DFD8C8] bg-white text-xs"
                          />
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={opt.upside}
                              onChange={(e) => {
                                const next = [...draftPlan.options] as PackPlanContent['options'];
                                next[i] = {...opt, upside: e.target.value};
                                setDraftPlan({...draftPlan, options: next});
                              }}
                              placeholder="Upside"
                              className="w-full px-3 py-1.5 rounded-lg border border-[#DFD8C8] bg-white text-xs"
                            />
                            <input
                              type="text"
                              value={opt.tradeOff}
                              onChange={(e) => {
                                const next = [...draftPlan.options] as PackPlanContent['options'];
                                next[i] = {...opt, tradeOff: e.target.value};
                                setDraftPlan({...draftPlan, options: next});
                              }}
                              placeholder="Trade-off"
                              className="w-full px-3 py-1.5 rounded-lg border border-[#DFD8C8] bg-white text-xs"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#6B6D88] mb-2">
                      7-day plan (5 tickable steps)
                    </label>
                    <div className="space-y-2">
                      {draftPlan.sevenDayPlan.map((step, i) => (
                        <div key={step.id || `st-${i}`} className="flex gap-2">
                          <input
                            type="text"
                            value={step.dayLabel}
                            onChange={(e) => {
                              const next = [
                                ...draftPlan.sevenDayPlan,
                              ] as PackPlanContent['sevenDayPlan'];
                              next[i] = {...step, dayLabel: e.target.value};
                              setDraftPlan({...draftPlan, sevenDayPlan: next});
                            }}
                            className="w-28 px-2.5 py-2 rounded-xl border border-[#DFD8C8] text-xs font-medium"
                          />
                          <input
                            type="text"
                            value={step.text}
                            onChange={(e) => {
                              const next = [
                                ...draftPlan.sevenDayPlan,
                              ] as PackPlanContent['sevenDayPlan'];
                              next[i] = {...step, text: e.target.value};
                              setDraftPlan({...draftPlan, sevenDayPlan: next});
                            }}
                            className="flex-1 px-3 py-2 rounded-xl border border-[#DFD8C8] text-sm"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#6B6D88] mb-1">
                      What to avoid (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={draftPlan.whatToAvoid.join('\n')}
                      onChange={(e) =>
                        setDraftPlan({
                          ...draftPlan,
                          whatToAvoid: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#DFD8C8] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#6B6D88] mb-1">
                      7-day check-in question
                    </label>
                    <input
                      type="text"
                      value={draftPlan.checkInQuestion}
                      onChange={(e) =>
                        setDraftPlan({...draftPlan, checkInQuestion: e.target.value})
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#DFD8C8] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#6B6D88] mb-1">
                      Internal guide note (not shown to user)
                    </label>
                    <textarea
                      rows={2}
                      value={guideNotes}
                      onChange={(e) => setGuideNotes(e.target.value)}
                      placeholder="Optional note for other guides…"
                      className="w-full px-3 py-2 rounded-xl border border-[#DFD8C8] text-sm"
                    />
                  </div>

                  {/* Action Bar */}
                  <div className="pt-4 border-t border-[#EFE9DB] space-y-3">
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveEdits}
                        className="px-4 py-2.5 rounded-xl border border-[#1C1F4D] text-[#1C1F4D] text-sm font-semibold hover:bg-[#F5F2EA] disabled:opacity-50"
                      >
                        Save edits
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleApprove}
                        className="px-5 py-2.5 rounded-xl bg-[#1E6B3E] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                      >
                        Approve &amp; release (sets check-in +7 days)
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2 items-center pt-1">
                      <input
                        type="text"
                        value={sendBackReason}
                        onChange={(e) => setSendBackReason(e.target.value)}
                        placeholder="Reason to send back (changes_requested)…"
                        className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-[#DFD8C8] text-xs"
                      />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSendBack}
                        className="px-4 py-2 rounded-xl bg-[#FDF0EE] border border-[#F3C5BD] text-[#9A2E20] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                      >
                        Send back
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
