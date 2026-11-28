import crypto from 'crypto';
import {DateTime} from 'luxon';
import type {
  ClientDetailResponse,
  ClientListItem,
  ClientPackSummary,
  ConsoleCounts,
  DashboardDailyPoint,
  DashboardResponse,
  DashboardWindowMetrics,
  GuideNoteRecord,
  RefundRequestRecord,
} from '../../src/types/console.ts';
import type {SituationKey} from '../../src/types/divtara.ts';
import type {ClarityProductKey} from '../../src/types/pack.ts';
import {deleteUserAsks, listAllAsks, listUserAsks} from '../ask/service.ts';
import {deleteUserCallRequests, getAllCallRequestsRaw} from '../calls/service.ts';
import {deleteUserChartCache, getAnyCachedUserChart} from '../chart/cache.ts';
import {
  getContentBundle,
  getContextLabelsAndChips,
  getSituationRow,
} from '../content/store.ts';
import {computeConsecutiveStreak, getIstDateString} from '../daily/ist.ts';
import {
  deleteUserDailyData,
  listAllDailyNotes,
  listAllMoods,
  listUserMoodsLastNDays,
} from '../daily/service.ts';
import {getAdminDb} from '../firebaseAdmin.ts';
import {
  deleteUserOrdersAndEntitlements,
  listAllOrders,
  listUserOrders,
} from '../orders/service.ts';
import {deleteUserPacks, listPacksForReview} from '../packs/service.ts';
import {deleteUserFcmTokens} from '../push/service.ts';
import {
  buildSummaryChips,
  deleteUserFeedback,
  deleteUserSummaryCache,
  listAllFeedback,
  listAllSummaries,
} from '../summary/service.ts';
import {deleteUserWaQueueItems, listWaQueue} from '../whatsapp/service.ts';

interface StoredUserDoc {
  uid: string;
  name?: string;
  phone?: string;
  birthDate?: string;
  birthPlace?: {city?: string; state?: string; country?: string};
  situation?: SituationKey;
  contextAnswers?: number[];
  note?: string;
  onboardingCompleted?: boolean;
  consent?: {acceptedAt?: unknown; policyVersion?: string};
  createdAt?: unknown;
  updatedAt?: unknown;
}

const guideNotesMemory = new Map<string, GuideNoteRecord>();
const refundRequestsMemory = new Map<string, RefundRequestRecord>();

function toIsoStringSafe(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && 'toDate' in value && typeof (value as {toDate: () => Date}).toDate === 'function') {
    try {
      return (value as {toDate: () => Date}).toDate().toISOString();
    } catch {
      return null;
    }
  }
  return null;
}

function isoToIstDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const dt = DateTime.fromISO(iso, {zone: 'utc'}).setZone('Asia/Kolkata');
  if (!dt.isValid) return null;
  return dt.toISODate();
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return Math.round(sorted[mid] * 10) / 10;
  }
  return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
}

// =========================================================================
// Guide Notes (guideNotes/{uid}) — guide/admin only
// =========================================================================

export async function getGuideNote(uid: string): Promise<GuideNoteRecord | null> {
  try {
    const db = getAdminDb();
    const snap = await db.collection('guideNotes').doc(uid).get();
    if (snap.exists) {
      const data = snap.data() as GuideNoteRecord;
      const rec: GuideNoteRecord = {
        uid,
        note: typeof data.note === 'string' ? data.note : '',
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : 'guide',
        updatedAt: toIsoStringSafe(data.updatedAt) ?? new Date().toISOString(),
      };
      guideNotesMemory.set(uid, rec);
      return rec;
    }
  } catch {
    // Graceful fallback to memory mirror
  }
  return guideNotesMemory.get(uid) ?? null;
}

export async function saveGuideNote(
  uid: string,
  noteRaw: string,
  updatedBy: string
): Promise<{record: GuideNoteRecord; persistedToFirestore: boolean}> {
  const note = noteRaw.trim().slice(0, 2000);
  const record: GuideNoteRecord = {
    uid,
    note,
    updatedBy: updatedBy.trim().slice(0, 120) || 'guide',
    updatedAt: new Date().toISOString(),
  };

  guideNotesMemory.set(uid, record);

  let persistedToFirestore = false;
  try {
    const db = getAdminDb();
    await db.collection('guideNotes').doc(uid).set(record, {merge: false});
    persistedToFirestore = true;
  } catch {
    persistedToFirestore = false;
  }

  return {record, persistedToFirestore};
}

export async function deleteGuideNote(uid: string): Promise<void> {
  guideNotesMemory.delete(uid);
  try {
    const db = getAdminDb();
    await db.collection('guideNotes').doc(uid).delete();
  } catch {
    // Best-effort cleanup
  }
}

// =========================================================================
// Refund Requests (refundRequests/{id}) — placeholder, no payment action
// =========================================================================

export async function listUserRefundRequests(uid: string): Promise<RefundRequestRecord[]> {
  const merged = new Map<string, RefundRequestRecord>();
  for (const item of refundRequestsMemory.values()) {
    if (item.uid === uid) merged.set(item.id, item);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('refundRequests').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as RefundRequestRecord;
      const id = data.id || docSnap.id;
      const rec = {...data, id};
      merged.set(id, rec);
      refundRequestsMemory.set(id, rec);
    }
  } catch {
    // Graceful fallback to memory mirror
  }
  return Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createRefundRequest(input: {
  uid: string;
  orderId?: string | null;
  reason?: string;
  recordedBy: string;
}): Promise<{record: RefundRequestRecord; persistedToFirestore: boolean}> {
  const id = `ref_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const record: RefundRequestRecord = {
    id,
    uid: input.uid,
    orderId:
      typeof input.orderId === 'string' && input.orderId.trim()
        ? input.orderId.trim().slice(0, 120)
        : null,
    reason: (input.reason ?? '').trim().slice(0, 400) || 'Marked refund requested from console',
    status: 'requested',
    recordedBy: input.recordedBy.trim().slice(0, 120) || 'guide',
    createdAt: new Date().toISOString(),
  };

  refundRequestsMemory.set(id, record);

  let persistedToFirestore = false;
  try {
    const db = getAdminDb();
    await db.collection('refundRequests').doc(id).set(record, {merge: false});
    persistedToFirestore = true;
  } catch {
    persistedToFirestore = false;
  }

  return {record, persistedToFirestore};
}

export async function deleteUserRefundRequests(uid: string): Promise<void> {
  for (const [id, rec] of refundRequestsMemory.entries()) {
    if (rec.uid === uid) refundRequestsMemory.delete(id);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('refundRequests').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      await docSnap.ref.delete();
    }
  } catch {
    // Best-effort cleanup
  }
}

// =========================================================================
// Console Counts
// =========================================================================

export async function getConsoleCounts(): Promise<ConsoleCounts> {
  const [inReviewPacks, allCalls, pendingWa] = await Promise.all([
    listPacksForReview('in_review'),
    getAllCallRequestsRaw(),
    listWaQueue('pending'),
  ]);

  const callsNeedingScheduling = allCalls.filter(
    (c) => c.status === 'requested' || c.status === 'confirming'
  ).length;

  return {
    inReviewPacks: inReviewPacks.length,
    callsNeedingScheduling,
    pendingWhatsapp: pendingWa.length,
  };
}

// =========================================================================
// Client Discovery & Detail (/console/clients & /console/clients/:uid)
// =========================================================================

async function fetchFirestoreUsers(): Promise<Map<string, StoredUserDoc>> {
  const map = new Map<string, StoredUserDoc>();
  try {
    const db = getAdminDb();
    const snap = await db.collection('users').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as StoredUserDoc;
      const uid = data.uid || docSnap.id;
      map.set(uid, {...data, uid});
    }
  } catch {
    // Preview fallback: synthesize client list from in-memory activity stores
  }
  return map;
}

export async function searchClients(rawQuery = ''): Promise<ClientListItem[]> {
  const todayIst = getIstDateString(new Date());
  const [
    usersMap,
    packs,
    calls,
    orders,
    summaries,
    dailyNotes,
    asks,
    waItems,
    {bundle},
  ] = await Promise.all([
    fetchFirestoreUsers(),
    listPacksForReview('all'),
    getAllCallRequestsRaw(),
    listAllOrders(),
    listAllSummaries(),
    listAllDailyNotes(),
    listAllAsks(),
    listWaQueue('all'),
    getContentBundle(false),
  ]);

  const uidSet = new Set<string>(usersMap.keys());
  for (const p of packs) uidSet.add(p.uid);
  for (const c of calls) uidSet.add(c.uid);
  for (const o of orders) uidSet.add(o.uid);
  for (const s of summaries) uidSet.add(s.uid);
  for (const d of dailyNotes) uidSet.add(d.uid);
  for (const a of asks) uidSet.add(a.uid);
  for (const w of waItems) uidSet.add(w.uid);

  const items: ClientListItem[] = [];

  for (const uid of uidSet) {
    if (uid.startsWith('__safety_lab_')) continue;
    const uDoc = usersMap.get(uid);
    const userPacks = packs.filter((p) => p.uid === uid);
    const userCalls = calls.filter((c) => c.uid === uid);
    const userSummary = summaries.find((s) => s.uid === uid) ?? null;
    const userNotes = dailyNotes.filter((n) => n.uid === uid);
    const userAsks = asks.filter((a) => a.uid === uid);
    const userWa = waItems.filter((w) => w.uid === uid);

    const name =
      (uDoc?.name ?? '').trim() ||
      userPacks.find((p) => p.userName)?.userName ||
      userCalls.find((c) => c.userName)?.userName ||
      userWa.find((w) => w.recipientName && w.recipientName !== 'Friend')?.recipientName ||
      'Member';

    const phone =
      (uDoc?.phone ?? '').trim() ||
      userPacks.find((p) => p.userPhone)?.userPhone ||
      userCalls.find((c) => c.userPhone)?.userPhone ||
      userWa.find((w) => w.recipientPhone)?.recipientPhone ||
      '';

    const city = (uDoc?.birthPlace?.city ?? '').trim();
    const situation: SituationKey | null =
      uDoc?.situation ?? userSummary?.situation ?? userPacks[0]?.situation ?? userNotes[0]?.situation ?? null;
    const situationLabel = situation ? getSituationRow(bundle, situation).label : 'Not set';

    const openedDates = userNotes.filter((n) => Boolean(n.readAt)).map((n) => n.dateIst);
    const streak = computeConsecutiveStreak(openedDates, todayIst);

    const timestamps = [
      toIsoStringSafe(uDoc?.updatedAt),
      toIsoStringSafe(uDoc?.createdAt),
      userPacks[0]?.updatedAt ?? null,
      userCalls[0]?.updatedAt ?? null,
      userSummary?.updatedAt ?? null,
      userNotes[0]?.updatedAt ?? null,
      userAsks[0]?.createdAt ?? null,
    ].filter((t): t is string => Boolean(t));
    timestamps.sort((a, b) => b.localeCompare(a));

    items.push({
      uid,
      name,
      phone,
      city,
      situation,
      situationLabel,
      onboardingCompleted: Boolean(uDoc?.onboardingCompleted || userSummary || userPacks.length > 0),
      consentDate: toIsoStringSafe(uDoc?.consent?.acceptedAt) ?? toIsoStringSafe(uDoc?.createdAt),
      packsCount: userPacks.length,
      latestPackStatus: userPacks[0]?.status ?? null,
      callsCount: userCalls.length,
      streak,
      lastActiveAt: timestamps[0] ?? null,
    });
  }

  const q = rawQuery.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');

  const filtered = q
    ? items.filter((item) => {
        const nameMatch = item.name.toLowerCase().includes(q);
        const uidMatch = item.uid.toLowerCase().includes(q);
        const cityMatch = item.city.toLowerCase().includes(q);
        const phoneMatch =
          item.phone.toLowerCase().includes(q) ||
          (qDigits.length >= 3 && item.phone.replace(/\D/g, '').includes(qDigits));
        return nameMatch || uidMatch || cityMatch || phoneMatch;
      })
    : items;

  return filtered.sort((a, b) => (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? ''));
}

export async function getClientDetail(
  uid: string,
  now: Date = new Date()
): Promise<ClientDetailResponse | null> {
  const todayIst = getIstDateString(now);

  let uDoc: StoredUserDoc | null = null;
  try {
    const db = getAdminDb();
    const snap = await db.collection('users').doc(uid).get();
    if (snap.exists) {
      uDoc = {...(snap.data() as StoredUserDoc), uid};
    }
  } catch {
    // Graceful fallback when Firestore IAM is unavailable
  }

  const [
    allPacks,
    allCalls,
    userAsks,
    moodsLast14Days,
    userOrders,
    allWa,
    allNotes,
    allSummaries,
    cachedChart,
    guideNote,
    refundRequests,
    {bundle},
  ] = await Promise.all([
    listPacksForReview('all'),
    getAllCallRequestsRaw(),
    listUserAsks(uid),
    listUserMoodsLastNDays(uid, 14, now),
    listUserOrders(uid),
    listWaQueue('all'),
    listAllDailyNotes(),
    listAllSummaries(),
    getAnyCachedUserChart(uid),
    getGuideNote(uid),
    listUserRefundRequests(uid),
    getContentBundle(false),
  ]);

  const userPacks = allPacks.filter((p) => p.uid === uid);
  const userCalls = allCalls
    .filter((c) => c.uid === uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const userWa = allWa.filter((w) => w.uid === uid);
  const userNotes = allNotes.filter((n) => n.uid === uid);
  const userSummary = allSummaries.find((s) => s.uid === uid) ?? null;

  const hasAnyRecord = Boolean(
    uDoc ||
      userPacks.length ||
      userCalls.length ||
      userAsks.length ||
      moodsLast14Days.length ||
      userOrders.length ||
      userWa.length ||
      userNotes.length ||
      userSummary ||
      cachedChart ||
      guideNote ||
      refundRequests.length
  );

  if (!hasAnyRecord) {
    return null;
  }

  const situation: SituationKey | null =
    uDoc?.situation ?? userSummary?.situation ?? userPacks[0]?.situation ?? userNotes[0]?.situation ?? null;
  const situationLabel = situation ? getSituationRow(bundle, situation).label : 'Not set';

  let contextChips: string[] = [];
  if (situation && Array.isArray(uDoc?.contextAnswers) && uDoc.contextAnswers.length > 0) {
    contextChips = getContextLabelsAndChips(bundle, situation, uDoc.contextAnswers).chips;
  } else if (userSummary?.contextChips?.length) {
    contextChips = userSummary.contextChips;
  } else if (userPacks[0]?.contextChips?.length) {
    contextChips = userPacks[0].contextChips;
  }

  const name =
    (uDoc?.name ?? '').trim() ||
    userPacks.find((p) => p.userName)?.userName ||
    userCalls.find((c) => c.userName)?.userName ||
    userWa.find((w) => w.recipientName && w.recipientName !== 'Friend')?.recipientName ||
    'Member';

  const phone =
    (uDoc?.phone ?? '').trim() ||
    userPacks.find((p) => p.userPhone)?.userPhone ||
    userCalls.find((c) => c.userPhone)?.userPhone ||
    userWa.find((w) => w.recipientPhone)?.recipientPhone ||
    '';

  const cityParts = [uDoc?.birthPlace?.city, uDoc?.birthPlace?.state]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());

  const chartSummaryChips: string[] = userSummary?.chips?.length
    ? [...userSummary.chips]
    : cachedChart
      ? [...buildSummaryChips(cachedChart)]
      : [];

  const packSummaries: ClientPackSummary[] = userPacks.map((pack) => {
    const totalSteps = pack.stepCompletions.length || 5;
    const completedSteps = pack.stepCompletions.filter(Boolean).length;
    const completionPct = Math.round((completedSteps / totalSteps) * 100);
    return {pack, completedSteps, totalSteps, completionPct};
  });

  const openedDates = userNotes.filter((n) => Boolean(n.readAt)).map((n) => n.dateIst);
  const streak = computeConsecutiveStreak(openedDates, todayIst);

  return {
    profile: {
      uid,
      name,
      phone,
      city: cityParts.join(', ') || 'Not set',
      birthDate: uDoc?.birthDate ?? cachedChart?.input.birthDate ?? null,
      situation,
      situationLabel,
      contextChips,
      userNote: (uDoc?.note ?? userPacks[0]?.userNote ?? '').trim(),
      onboardingCompleted: Boolean(uDoc?.onboardingCompleted || userSummary || userPacks.length > 0),
      consentDate: toIsoStringSafe(uDoc?.consent?.acceptedAt) ?? toIsoStringSafe(uDoc?.createdAt),
      createdAt: toIsoStringSafe(uDoc?.createdAt) ?? userSummary?.createdAt ?? userPacks[0]?.createdAt ?? null,
    },
    chartSummaryChips,
    packs: packSummaries,
    callRequests: userCalls,
    asks: userAsks,
    moodsLast14Days,
    streak,
    orders: userOrders,
    waItems: userWa,
    guideNote,
    refundRequests,
  };
}

// =========================================================================
// Dashboard Metrics (IST Today & Last 7 Days + 7-day bar series)
// =========================================================================

export async function getDashboardMetrics(now: Date = new Date()): Promise<DashboardResponse> {
  const nowIst = DateTime.fromJSDate(now, {zone: 'utc'}).setZone('Asia/Kolkata').startOf('day');
  const todayIst = nowIst.toISODate() ?? getIstDateString(now);

  const last7Dates: string[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = nowIst.minus({days: offset});
    last7Dates.push(d.toISODate() ?? todayIst);
  }
  const last7Set = new Set(last7Dates);

  const [
    usersMap,
    summaries,
    dailyNotes,
    asks,
    orders,
    packs,
    calls,
    waItems,
    feedbackList,
  ] = await Promise.all([
    fetchFirestoreUsers(),
    listAllSummaries(),
    listAllDailyNotes(),
    listAllAsks(),
    listAllOrders(),
    listPacksForReview('all'),
    getAllCallRequestsRaw(),
    listWaQueue('all'),
    listAllFeedback(),
  ]);

  const cleanAsks = asks.filter((a) => !a.uid.startsWith('__safety_lab_'));

  // Synthesize signup timestamps from Firestore users or earliest activity per uid
  const userRecords = new Map<
    string,
    {signupIst: string | null; onboardingCompleted: boolean}
  >();

  for (const [uid, u] of usersMap.entries()) {
    userRecords.set(uid, {
      signupIst: isoToIstDate(toIsoStringSafe(u.createdAt)),
      onboardingCompleted: Boolean(u.onboardingCompleted),
    });
  }
  for (const s of summaries) {
    if (!userRecords.has(s.uid)) {
      userRecords.set(s.uid, {
        signupIst: isoToIstDate(s.createdAt),
        onboardingCompleted: true,
      });
    }
  }
  for (const p of packs) {
    if (!userRecords.has(p.uid)) {
      userRecords.set(p.uid, {
        signupIst: isoToIstDate(p.createdAt),
        onboardingCompleted: true,
      });
    }
  }
  for (const o of orders) {
    if (!userRecords.has(o.uid)) {
      userRecords.set(o.uid, {
        signupIst: isoToIstDate(o.createdAt),
        onboardingCompleted: true,
      });
    }
  }

  // Group opened daily note dates per user for streak calculation
  const openedByUid = new Map<string, string[]>();
  for (const note of dailyNotes) {
    if (!note.readAt) continue;
    const arr = openedByUid.get(note.uid) ?? [];
    arr.push(note.dateIst);
    openedByUid.set(note.uid, arr);
  }

  function computeWindow(inWindow: (dateIst: string | null) => boolean): DashboardWindowMetrics {
    let signups = 0;
    let onboardingCompleted = 0;
    for (const rec of userRecords.values()) {
      if (inWindow(rec.signupIst)) {
        signups++;
        if (rec.onboardingCompleted) onboardingCompleted++;
      }
    }
    const onboardingCompletionPct =
      signups > 0 ? Math.round((onboardingCompleted / signups) * 100) : 0;

    const freeSummaries = summaries.filter((s) => inWindow(isoToIstDate(s.createdAt))).length;

    const openedNotesInWindow = dailyNotes.filter(
      (n) => Boolean(n.readAt) && inWindow(n.dateIst)
    );
    const dailyNotesOpened = openedNotesInWindow.length;

    const activeUidsInWindow = new Set(openedNotesInWindow.map((n) => n.uid));
    let avgStreak = 0;
    if (activeUidsInWindow.size > 0) {
      let sum = 0;
      for (const uid of activeUidsInWindow) {
        sum += computeConsecutiveStreak(openedByUid.get(uid) ?? [], todayIst);
      }
      avgStreak = Math.round((sum / activeUidsInWindow.size) * 10) / 10;
    }

    const asksInWindow = cleanAsks.filter((a) => inWindow(a.dateIst));
    const asksTotal = asksInWindow.length;
    const asksRedirected = asksInWindow.filter((a) => a.offTopic).length;
    const asksRedirectedPct =
      asksTotal > 0 ? Math.round((asksRedirected / asksTotal) * 100) : 0;

    const testUnlocksByProduct: Record<ClarityProductKey, number> = {
      clarity_pack: 0,
      clarity_pack_call: 0,
      guide_call: 0,
    };
    const ordersInWindow = orders.filter((o) => inWindow(isoToIstDate(o.createdAt)));
    for (const ord of ordersInWindow) {
      if (ord.product in testUnlocksByProduct) {
        testUnlocksByProduct[ord.product] += 1;
      }
    }
    const testUnlocksTotal = ordersInWindow.length;

    const packsInReview = packs.filter(
      (p) => p.status === 'in_review' && inWindow(isoToIstDate(p.createdAt))
    ).length;
    const releasedInWindow = packs.filter(
      (p) => p.status === 'released' && inWindow(isoToIstDate(p.releasedAt ?? p.updatedAt))
    );
    const packsReleased = releasedInWindow.length;

    const reviewDurationsMin: number[] = [];
    for (const p of releasedInWindow) {
      const startMs = Date.parse(p.createdAt);
      const endMs = Date.parse(p.releasedAt ?? p.updatedAt);
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
        reviewDurationsMin.push((endMs - startMs) / 60000);
      }
    }
    const medianReviewTimeMinutes = median(reviewDurationsMin);

    const callsRequested = calls.filter((c) => inWindow(isoToIstDate(c.createdAt))).length;
    const callsScheduled = calls.filter(
      (c) =>
        (c.status === 'scheduled' || c.status === 'completed') &&
        inWindow(isoToIstDate(c.updatedAt))
    ).length;
    const callsCompleted = calls.filter(
      (c) => c.status === 'completed' && inWindow(isoToIstDate(c.updatedAt))
    ).length;

    const waPending = waItems.filter(
      (w) => w.status === 'pending' && inWindow(isoToIstDate(w.createdAt))
    ).length;
    const waSent = waItems.filter(
      (w) => w.status === 'sent' && inWindow(isoToIstDate(w.sentAt ?? w.updatedAt))
    ).length;

    const feedbackInWindow = feedbackList.filter((f) => inWindow(isoToIstDate(f.createdAt)));
    const fitYes = feedbackInWindow.filter((f) => f.fit === 'yes').length;
    const fitNotQuite = feedbackInWindow.filter((f) => f.fit === 'no').length;

    return {
      signups,
      onboardingCompleted,
      onboardingCompletionPct,
      freeSummaries,
      dailyNotesOpened,
      avgStreak,
      asksTotal,
      asksRedirected,
      asksRedirectedPct,
      testUnlocksTotal,
      testUnlocksByProduct,
      packsInReview,
      packsReleased,
      medianReviewTimeMinutes,
      callsRequested,
      callsScheduled,
      callsCompleted,
      waPending,
      waSent,
      fitYes,
      fitNotQuite,
    };
  }

  const today = computeWindow((d) => d === todayIst);
  const last7Days = computeWindow((d) => Boolean(d && last7Set.has(d)));

  const dailySeries: DashboardDailyPoint[] = last7Dates.map((dateIst) => {
    const dt = DateTime.fromISO(dateIst, {zone: 'Asia/Kolkata'});
    const label = dt.isValid ? dt.toFormat('d LLL') : dateIst;
    let signups = 0;
    for (const rec of userRecords.values()) {
      if (rec.signupIst === dateIst) signups++;
    }
    const summariesCount = summaries.filter((s) => isoToIstDate(s.createdAt) === dateIst).length;
    const notesCount = dailyNotes.filter((n) => Boolean(n.readAt) && n.dateIst === dateIst).length;
    const asksCount = cleanAsks.filter((a) => a.dateIst === dateIst).length;
    const unlocksCount = orders.filter((o) => isoToIstDate(o.createdAt) === dateIst).length;

    return {
      dateIst,
      label,
      signups,
      summaries: summariesCount,
      dailyNotes: notesCount,
      asks: asksCount,
      testUnlocks: unlocksCount,
    };
  });

  return {
    todayIst,
    generatedAt: now.toISOString(),
    today,
    last7Days,
    dailySeries,
  };
}

// =========================================================================
// Complete DPDP "Delete my data" across ALL collections (Step 15)
// =========================================================================

export async function deleteAllUserAccountData(uid: string): Promise<{
  ok: true;
  uid: string;
  deletedCollections: string[];
}> {
  await Promise.all([
    deleteUserChartCache(uid),
    deleteUserSummaryCache(uid),
    deleteUserFeedback(uid),
    deleteUserOrdersAndEntitlements(uid),
    deleteUserPacks(uid),
    deleteUserCallRequests(uid),
    deleteUserDailyData(uid),
    deleteUserAsks(uid),
    deleteUserFcmTokens(uid),
    deleteGuideNote(uid),
    deleteUserWaQueueItems(uid),
    deleteUserRefundRequests(uid),
  ]);

  // Best-effort server-side cleanup of users/{uid} and its consentLogs subcollection
  try {
    const db = getAdminDb();
    const userRef = db.collection('users').doc(uid);
    const consentSnap = await userRef.collection('consentLogs').get();
    for (const docSnap of consentSnap.docs) {
      await docSnap.ref.delete();
    }
    await userRef.delete();
  } catch {
    // Client SDK also deletes users/{uid} & subcollections during deleteAccountAndData
  }

  return {
    ok: true,
    uid,
    deletedCollections: [
      'users',
      'consentLogs',
      'fcmTokens',
      'charts',
      'summaries',
      'feedback',
      'orders',
      'entitlements',
      'packs',
      'callRequests',
      'dailyNotes',
      'moods',
      'asks',
      'guideNotes',
      'waQueue',
      'refundRequests',
    ],
  };
}

export function resetConsoleMemoryForTest(): void {
  guideNotesMemory.clear();
  refundRequestsMemory.clear();
}
