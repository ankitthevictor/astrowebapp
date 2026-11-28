import crypto from 'crypto';
import {DateTime} from 'luxon';
import type {WaQueueItem, WaQueueStatus, WaTriggerKey} from '../../src/types/ops.ts';
import {getContentBundle, getWaTemplateForTrigger} from '../content/store.ts';
import {getAdminDb} from '../firebaseAdmin.ts';

const waQueueMemoryStore = new Map<string, WaQueueItem>();

export function getPublicAppUrl(): string {
  const raw = (process.env.APP_URL || process.env.APP_PUBLIC_URL || '').trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, '');
  }
  return 'https://divtara.app';
}

/**
 * Normalizes a phone number into digits-only international format for https://wa.me/<digits>.
 * - Strips +, spaces, hyphens, parentheses, etc.
 * - 10-digit Indian mobile numbers (e.g. "9876543210") default to country code 91 -> "919876543210".
 * - 11-digit numbers starting with 0 (e.g. "09876543210") drop the leading 0 and prepend 91.
 * - Already international numbers (e.g. "+91 99999 99999", "+1 415 555 0199") keep their country code.
 */
export function normalizePhoneForWaMe(rawPhone: string): string {
  const digits = (rawPhone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Builds a clean wa.me deep link for manual sending by ops.
 */
export function buildWaMeUrl(rawPhone: string, messageText: string): string {
  const normalized = normalizePhoneForWaMe(rawPhone);
  const encoded = encodeURIComponent(messageText.trim());
  if (!normalized) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${normalized}?text=${encoded}`;
}

export function renderWaTemplate(templateBody: string, vars: Record<string, string>): string {
  return templateBody.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = vars[key];
    return typeof val === 'string' && val.trim().length > 0 ? val.trim() : '';
  });
}

export function formatIstDateTimeServer(isoUtc: string): string {
  const dt = DateTime.fromISO(isoUtc, {zone: 'utc'}).setZone('Asia/Kolkata');
  if (!dt.isValid) return isoUtc;
  return dt.toFormat('ccc, d LLL · h:mm a');
}

/**
 * Reminder is due when the scheduled call is in the future and <= 2 hours away.
 * Because queue items are deduplicated by `call_reminder:${callId}`, running the
 * scheduler every 15–30 minutes sends exactly one reminder roughly 2 hours ahead.
 */
export function isCallReminderDue(scheduledAtIso: string, now: Date = new Date()): boolean {
  const scheduledMs = Date.parse(scheduledAtIso);
  if (!Number.isFinite(scheduledMs)) return false;
  const diffMs = scheduledMs - now.getTime();
  const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
  return diffMs > 0 && diffMs <= TWO_HOURS_MS;
}

/**
 * Day 7 / Day 30 post-release check-in timing window (evaluated in IST calendar days).
 * Due once `now` in IST has reached at least `targetDays` calendar days after `releasedAt`
 * (and within a 7-day grace window so old historical packs don't spam forever if backfilled).
 */
export function isCheckInDue(
  releasedAtIso: string,
  targetDays: 7 | 30,
  now: Date = new Date()
): boolean {
  const releasedIst = DateTime.fromISO(releasedAtIso, {zone: 'utc'})
    .setZone('Asia/Kolkata')
    .startOf('day');
  if (!releasedIst.isValid) return false;
  const nowIst = DateTime.fromJSDate(now, {zone: 'utc'})
    .setZone('Asia/Kolkata')
    .startOf('day');
  const diffDays = Math.floor(nowIst.diff(releasedIst, 'days').days);
  return diffDays >= targetDays && diffDays <= targetDays + 7;
}

function makeQueueIdFromDedupeKey(dedupeKey: string): string {
  const hash = crypto.createHash('sha256').update(dedupeKey).digest('hex').slice(0, 16);
  const safePrefix = dedupeKey
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `waq_${safePrefix}_${hash}`;
}

export async function lookupUserContact(
  uid: string,
  fallbackName?: string,
  fallbackPhone?: string
): Promise<{name: string; phone: string}> {
  let name = (fallbackName ?? '').trim();
  let phone = (fallbackPhone ?? '').trim();

  if (name && phone) {
    return {name, phone};
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('users').doc(uid).get();
    if (snap.exists) {
      const data = snap.data() as Record<string, unknown>;
      if (!name && typeof data.name === 'string') name = data.name.trim();
      if (!phone && typeof data.phone === 'string') phone = data.phone.trim();
    }
  } catch {
    // Graceful fallback in preview when Admin Firestore IAM is unavailable
  }

  return {
    name: name || 'Friend',
    phone: phone || '',
  };
}

export interface EnqueueWaMessageInput {
  dedupeKey: string;
  trigger: WaTriggerKey;
  uid: string;
  refId: string;
  recipientName?: string;
  recipientPhone?: string;
  vars?: Record<string, string>;
}

/**
 * Idempotently creates a WhatsApp queue item in `waQueue/{id}` using the
 * editable template from the content store (`waTemplates`).
 */
export async function enqueueWaMessage(
  input: EnqueueWaMessageInput
): Promise<{item: WaQueueItem; created: boolean; persistedToFirestore: boolean}> {
  const id = makeQueueIdFromDedupeKey(input.dedupeKey);

  // Check memory cache first
  const existingMem = waQueueMemoryStore.get(id);
  if (existingMem) {
    return {item: existingMem, created: false, persistedToFirestore: false};
  }

  // Check Firestore for idempotency across restarts
  try {
    const db = getAdminDb();
    const snap = await db.collection('waQueue').doc(id).get();
    if (snap.exists) {
      const existingDoc = snap.data() as WaQueueItem;
      waQueueMemoryStore.set(id, existingDoc);
      return {item: existingDoc, created: false, persistedToFirestore: true};
    }
  } catch {
    // Continue with memory mirror
  }

  const contact = await lookupUserContact(input.uid, input.recipientName, input.recipientPhone);
  const {bundle} = await getContentBundle(false);
  const template = getWaTemplateForTrigger(bundle, input.trigger);

  const publicUrl = getPublicAppUrl();
  const renderedText = renderWaTemplate(template.body, {
    name: contact.name,
    appUrl: publicUrl,
    appLink: publicUrl,
    ...(input.vars ?? {}),
  });

  const normalizedPhone = normalizePhoneForWaMe(contact.phone);
  const waMeUrl = buildWaMeUrl(contact.phone, renderedText);
  const nowIso = new Date().toISOString();

  const item: WaQueueItem = {
    id,
    dedupeKey: input.dedupeKey,
    trigger: input.trigger,
    uid: input.uid,
    refId: input.refId,
    recipientName: contact.name,
    recipientPhone: contact.phone,
    normalizedPhone,
    messageText: renderedText,
    waMeUrl,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
    sentAt: null,
    sentBy: null,
    skippedAt: null,
    skippedBy: null,
  };

  waQueueMemoryStore.set(id, item);

  let persistedToFirestore = false;
  try {
    const db = getAdminDb();
    await db.collection('waQueue').doc(id).set(item, {merge: false});
    persistedToFirestore = true;
  } catch {
    persistedToFirestore = false;
  }

  return {item, created: true, persistedToFirestore};
}

export async function listWaQueue(
  statusFilter: WaQueueStatus | 'all' = 'pending'
): Promise<WaQueueItem[]> {
  const merged = new Map<string, WaQueueItem>();
  for (const item of waQueueMemoryStore.values()) {
    merged.set(item.id, item);
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('waQueue').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as WaQueueItem;
      const itemId = data.id || docSnap.id;
      merged.set(itemId, {...data, id: itemId});
      waQueueMemoryStore.set(itemId, {...data, id: itemId});
    }
  } catch {
    // Graceful fallback to memory mirror
  }

  return Array.from(merged.values())
    .filter((item) => (statusFilter === 'all' ? true : item.status === statusFilter))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function getWaQueueItemById(id: string): Promise<WaQueueItem | null> {
  try {
    const db = getAdminDb();
    const snap = await db.collection('waQueue').doc(id).get();
    if (snap.exists) {
      const data = snap.data() as WaQueueItem;
      waQueueMemoryStore.set(id, data);
      return data;
    }
  } catch {
    // Fallback to memory mirror
  }
  return waQueueMemoryStore.get(id) ?? null;
}

export async function markWaQueueSent(
  id: string,
  sentBy: string
): Promise<{item: WaQueueItem; persistedToFirestore: boolean}> {
  const existing = await getWaQueueItemById(id);
  if (!existing) {
    throw new Error('WhatsApp queue item not found.');
  }

  const nowIso = new Date().toISOString();
  const updated: WaQueueItem = {
    ...existing,
    status: 'sent',
    sentAt: nowIso,
    sentBy,
    updatedAt: nowIso,
  };

  waQueueMemoryStore.set(id, updated);
  let persistedToFirestore = false;
  try {
    const db = getAdminDb();
    await db.collection('waQueue').doc(id).set(updated, {merge: false});
    persistedToFirestore = true;
  } catch {
    persistedToFirestore = false;
  }

  return {item: updated, persistedToFirestore};
}

export async function skipWaQueueItem(
  id: string,
  skippedBy: string
): Promise<{item: WaQueueItem; persistedToFirestore: boolean}> {
  const existing = await getWaQueueItemById(id);
  if (!existing) {
    throw new Error('WhatsApp queue item not found.');
  }

  const nowIso = new Date().toISOString();
  const updated: WaQueueItem = {
    ...existing,
    status: 'skipped',
    skippedAt: nowIso,
    skippedBy,
    updatedAt: nowIso,
  };

  waQueueMemoryStore.set(id, updated);
  let persistedToFirestore = false;
  try {
    const db = getAdminDb();
    await db.collection('waQueue').doc(id).set(updated, {merge: false});
    persistedToFirestore = true;
  } catch {
    persistedToFirestore = false;
  }

  return {item: updated, persistedToFirestore};
}

export async function deleteUserWaQueueItems(uid: string): Promise<void> {
  for (const [id, item] of waQueueMemoryStore.entries()) {
    if (item.uid === uid) waQueueMemoryStore.delete(id);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('waQueue').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      await docSnap.ref.delete();
    }
  } catch {
    // Best-effort cleanup
  }
}

export function resetWaQueueMemoryForTest(): void {
  waQueueMemoryStore.clear();
}
