import crypto from 'crypto';
import {DateTime} from 'luxon';
import type {
  CallLanguage,
  CallListFilter,
  CallRequestRecord,
  CallRequestStatus,
  CallTimeWindow,
  CallWindowSlot,
} from '../../src/types/ops.ts';
import {getAdminDb} from '../firebaseAdmin.ts';
import {getUserEntitlement} from '../orders/service.ts';
import {
  enqueueWaMessage,
  formatIstDateTimeServer,
  lookupUserContact,
} from '../whatsapp/service.ts';

const callsMemoryStore = new Map<string, CallRequestRecord>();

export const VALID_CALL_SLOTS = new Set<CallWindowSlot>(['Morning', 'Afternoon', 'Evening']);
export const VALID_CALL_LANGUAGES = new Set<CallLanguage>([
  'English',
  'Hindi',
  'Hinglish',
  'Kannada',
]);

/**
 * Explicit status state machine for Guide Call requests:
 * requested -> confirming | scheduled | cancelled
 * confirming -> scheduled | cancelled
 * scheduled -> completed | cancelled
 * completed -> (terminal)
 * cancelled -> (terminal)
 */
export const ALLOWED_CALL_TRANSITIONS: Record<CallRequestStatus, readonly CallRequestStatus[]> = {
  requested: ['confirming', 'scheduled', 'cancelled'],
  confirming: ['scheduled', 'cancelled'],
  scheduled: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransitionCallStatus(
  from: CallRequestStatus,
  to: CallRequestStatus
): boolean {
  return ALLOWED_CALL_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertCallStatusTransition(
  from: CallRequestStatus,
  to: CallRequestStatus
): void {
  if (!canTransitionCallStatus(from, to)) {
    throw new Error(`Invalid call status transition: "${from}" -> "${to}".`);
  }
}

export function isValidHttpsMeetLink(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function validateCallWindows(rawWindows: unknown): CallTimeWindow[] {
  if (!Array.isArray(rawWindows) || rawWindows.length < 2 || rawWindows.length > 3) {
    throw new Error('Please choose 2 to 3 preferred time windows.');
  }

  const seen = new Set<string>();
  const clean: CallTimeWindow[] = [];

  for (const item of rawWindows) {
    if (!item || typeof item !== 'object') {
      throw new Error('Each time window must include a date and time of day.');
    }
    const rec = item as Record<string, unknown>;
    const date = typeof rec.date === 'string' ? rec.date.trim() : '';
    const slot = typeof rec.slot === 'string' ? (rec.slot.trim() as CallWindowSlot) : ('' as CallWindowSlot);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Each preferred date must be in YYYY-MM-DD format.');
    }
    if (!VALID_CALL_SLOTS.has(slot)) {
      throw new Error('Each preferred time must be Morning, Afternoon, or Evening.');
    }

    const key = `${date}:${slot}`;
    if (seen.has(key)) {
      throw new Error('Please choose distinct preferred time windows.');
    }
    seen.add(key);
    clean.push({date, slot});
  }

  return clean;
}

export class GuideCallEntitlementError extends Error {
  statusCode = 403;
  constructor(message = 'A Guide Call unlock is required before requesting a call.') {
    super(message);
    this.name = 'GuideCallEntitlementError';
  }
}

async function persistCallRequest(
  record: CallRequestRecord
): Promise<{persistedToFirestore: boolean}> {
  callsMemoryStore.set(record.id, record);
  try {
    const db = getAdminDb();
    await db.collection('callRequests').doc(record.id).set(record, {merge: false});
    return {persistedToFirestore: true};
  } catch {
    return {persistedToFirestore: false};
  }
}

export interface CreateCallRequestInput {
  uid: string;
  packId?: string | null;
  userName?: string;
  userPhone?: string;
  windows: unknown;
  language: unknown;
  question: unknown;
}

export async function createCallRequest(
  input: CreateCallRequestInput
): Promise<{callRequest: CallRequestRecord; persistedToFirestore: boolean}> {
  const entitlement = await getUserEntitlement(input.uid);
  if (!entitlement || !entitlement.guideCallIncluded) {
    throw new GuideCallEntitlementError();
  }

  const windows = validateCallWindows(input.windows);
  const rawLang = typeof input.language === 'string' ? input.language.trim() : '';
  if (!VALID_CALL_LANGUAGES.has(rawLang as CallLanguage)) {
    throw new Error('Language must be English, Hindi, Hinglish, or Kannada.');
  }
  const question = typeof input.question === 'string' ? input.question.trim() : '';
  if (question.length < 3) {
    throw new Error('Please enter your question for the guide.');
  }
  if (question.length > 300) {
    throw new Error('Question must be 300 characters or fewer.');
  }

  const contact = await lookupUserContact(input.uid, input.userName, input.userPhone);
  const nowIso = new Date().toISOString();
  const id = `call_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  const record: CallRequestRecord = {
    id,
    uid: input.uid,
    packId: typeof input.packId === 'string' && input.packId.trim() ? input.packId.trim() : null,
    userName: contact.name,
    userPhone: contact.phone,
    windows,
    language: rawLang as CallLanguage,
    question,
    status: 'requested',
    scheduledAt: null,
    meetLink: null,
    guideName: null,
    nextStep: null,
    cancelReason: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const {persistedToFirestore} = await persistCallRequest(record);
  return {callRequest: record, persistedToFirestore};
}

export async function getCallRequestById(id: string): Promise<CallRequestRecord | null> {
  try {
    const db = getAdminDb();
    const snap = await db.collection('callRequests').doc(id).get();
    if (snap.exists) {
      const data = snap.data() as CallRequestRecord;
      const merged = {...data, id: data.id || snap.id};
      callsMemoryStore.set(id, merged);
      return merged;
    }
  } catch {
    // Fallback to memory mirror
  }
  return callsMemoryStore.get(id) ?? null;
}

export async function getLatestUserCallRequest(uid: string): Promise<CallRequestRecord | null> {
  const candidates = new Map<string, CallRequestRecord>();
  for (const item of callsMemoryStore.values()) {
    if (item.uid === uid) candidates.set(item.id, item);
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('callRequests').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as CallRequestRecord;
      const id = data.id || docSnap.id;
      const merged = {...data, id};
      candidates.set(id, merged);
      callsMemoryStore.set(id, merged);
    }
  } catch {
    // Fallback to memory mirror
  }

  const sorted = Array.from(candidates.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  return sorted[0] ?? null;
}

export async function getAllCallRequestsRaw(): Promise<CallRequestRecord[]> {
  const merged = new Map<string, CallRequestRecord>();
  for (const item of callsMemoryStore.values()) {
    merged.set(item.id, item);
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('callRequests').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as CallRequestRecord;
      const id = data.id || docSnap.id;
      const rec = {...data, id};
      merged.set(id, rec);
      callsMemoryStore.set(id, rec);
    }
  } catch {
    // Fallback to memory mirror
  }

  return Array.from(merged.values());
}

export function filterCallRequestsByPreset(
  records: CallRequestRecord[],
  filter: CallListFilter,
  now: Date = new Date()
): CallRequestRecord[] {
  const nowIst = DateTime.fromJSDate(now, {zone: 'utc'}).setZone('Asia/Kolkata');
  const todayIstDate = nowIst.toISODate();

  const filtered = records.filter((rec) => {
    switch (filter) {
      case 'needs_scheduling':
        return rec.status === 'requested' || rec.status === 'confirming';
      case 'today': {
        if (rec.status !== 'scheduled' || !rec.scheduledAt) return false;
        const schedIst = DateTime.fromISO(rec.scheduledAt, {zone: 'utc'}).setZone('Asia/Kolkata');
        return schedIst.isValid && schedIst.toISODate() === todayIstDate;
      }
      case 'upcoming': {
        if (rec.status !== 'scheduled' || !rec.scheduledAt) return false;
        const schedMs = Date.parse(rec.scheduledAt);
        return Number.isFinite(schedMs) && schedMs >= now.getTime();
      }
      case 'requested':
      case 'confirming':
      case 'scheduled':
      case 'completed':
      case 'cancelled':
        return rec.status === filter;
      case 'all':
      default:
        return true;
    }
  });

  if (filter === 'today' || filter === 'upcoming' || filter === 'scheduled') {
    return filtered.sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''));
  }
  return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listCallRequests(
  filter: CallListFilter = 'needs_scheduling'
): Promise<CallRequestRecord[]> {
  const all = await getAllCallRequestsRaw();
  return filterCallRequestsByPreset(all, filter);
}

export async function markCallConfirming(
  id: string
): Promise<{callRequest: CallRequestRecord; persistedToFirestore: boolean}> {
  const existing = await getCallRequestById(id);
  if (!existing) throw new Error('Call request not found.');
  assertCallStatusTransition(existing.status, 'confirming');

  const updated: CallRequestRecord = {
    ...existing,
    status: 'confirming',
    updatedAt: new Date().toISOString(),
  };

  const {persistedToFirestore} = await persistCallRequest(updated);
  return {callRequest: updated, persistedToFirestore};
}

export interface ScheduleCallInput {
  scheduledAt: string; // ISO string or IST datetime string
  meetLink: string;
  guideName: string;
}

export async function scheduleCallRequest(
  id: string,
  input: ScheduleCallInput
): Promise<{callRequest: CallRequestRecord; persistedToFirestore: boolean}> {
  const existing = await getCallRequestById(id);
  if (!existing) throw new Error('Call request not found.');
  assertCallStatusTransition(existing.status, 'scheduled');

  const parsedDt = DateTime.fromISO(input.scheduledAt, {zone: 'Asia/Kolkata'});
  if (!parsedDt.isValid) {
    throw new Error('Please enter a valid scheduled date and time (IST).');
  }
  const scheduledUtcIso = parsedDt.toUTC().toISO();
  if (!scheduledUtcIso) {
    throw new Error('Unable to parse scheduled date and time.');
  }

  const meetLink = (input.meetLink ?? '').trim();
  if (!isValidHttpsMeetLink(meetLink)) {
    throw new Error('Meet link must be a valid https:// URL.');
  }

  const guideName = (input.guideName ?? '').trim().slice(0, 80);
  if (!guideName) {
    throw new Error('Guide name is required.');
  }

  const updated: CallRequestRecord = {
    ...existing,
    status: 'scheduled',
    scheduledAt: scheduledUtcIso,
    meetLink,
    guideName,
    updatedAt: new Date().toISOString(),
  };

  const {persistedToFirestore} = await persistCallRequest(updated);

  // Auto-enqueue WhatsApp notification for call scheduled
  await enqueueWaMessage({
    dedupeKey: `call_scheduled:${updated.id}:${scheduledUtcIso}`,
    trigger: 'call_scheduled',
    uid: updated.uid,
    refId: updated.id,
    recipientName: updated.userName,
    recipientPhone: updated.userPhone,
    vars: {
      guideName: updated.guideName ?? 'your Divtara guide',
      scheduledIst: formatIstDateTimeServer(scheduledUtcIso),
    },
  });

  return {callRequest: updated, persistedToFirestore};
}

export async function completeCallRequest(
  id: string,
  nextStepRaw: string
): Promise<{callRequest: CallRequestRecord; persistedToFirestore: boolean}> {
  const existing = await getCallRequestById(id);
  if (!existing) throw new Error('Call request not found.');
  assertCallStatusTransition(existing.status, 'completed');

  const nextStep = (nextStepRaw ?? '').trim().slice(0, 500);
  if (nextStep.length < 3) {
    throw new Error('Please enter a short next step for the user.');
  }

  const updated: CallRequestRecord = {
    ...existing,
    status: 'completed',
    nextStep,
    updatedAt: new Date().toISOString(),
  };

  const {persistedToFirestore} = await persistCallRequest(updated);

  // Auto-enqueue WhatsApp notification for saved next step
  await enqueueWaMessage({
    dedupeKey: `next_step_saved:${updated.id}`,
    trigger: 'next_step_saved',
    uid: updated.uid,
    refId: updated.id,
    recipientName: updated.userName,
    recipientPhone: updated.userPhone,
    vars: {
      guideName: updated.guideName ?? 'your Divtara guide',
      nextStep,
    },
  });

  return {callRequest: updated, persistedToFirestore};
}

export async function cancelCallRequest(
  id: string,
  reason?: string
): Promise<{callRequest: CallRequestRecord; persistedToFirestore: boolean}> {
  const existing = await getCallRequestById(id);
  if (!existing) throw new Error('Call request not found.');
  assertCallStatusTransition(existing.status, 'cancelled');

  const updated: CallRequestRecord = {
    ...existing,
    status: 'cancelled',
    cancelReason: typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 200) : null,
    updatedAt: new Date().toISOString(),
  };

  const {persistedToFirestore} = await persistCallRequest(updated);
  return {callRequest: updated, persistedToFirestore};
}

export async function deleteUserCallRequests(uid: string): Promise<void> {
  for (const [id, rec] of callsMemoryStore.entries()) {
    if (rec.uid === uid) callsMemoryStore.delete(id);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('callRequests').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      await docSnap.ref.delete();
    }
  } catch {
    // Best-effort cleanup
  }
}

export function resetCallsMemoryForTest(): void {
  callsMemoryStore.clear();
}
