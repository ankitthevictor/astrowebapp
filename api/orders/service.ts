import crypto from 'crypto';
import type {
  ClarityProductKey,
  EntitlementRecord,
  OrderRecord,
  PaymentsMode,
  ProductCatalogEntry,
} from '../../src/types/pack.ts';
import {getAdminDb} from '../firebaseAdmin.ts';

export const CLARITY_PRODUCTS: Record<ClarityProductKey, ProductCatalogEntry> = {
  clarity_pack: {
    key: 'clarity_pack',
    label: 'Clarity Pack',
    subtitle: '7-day personal plan reviewed by a human guide',
    amount: 499,
    includesGuideCall: false,
  },
  clarity_pack_call: {
    key: 'clarity_pack_call',
    label: 'Clarity Pack + Guide call',
    subtitle: 'Clarity Pack + 20-minute call with your guide',
    amount: 999,
    includesGuideCall: true,
  },
  guide_call: {
    key: 'guide_call',
    label: 'Guide Call (20 min)',
    subtitle: 'One-to-one voice call with a human Divtara guide',
    amount: 499,
    includesGuideCall: true,
  },
};

export const DEFAULT_TEST_PHONE_ALLOWLIST = '+919999999999';

const ordersMemoryStore = new Map<string, OrderRecord>();
const entitlementsMemoryStore = new Map<string, EntitlementRecord>();

export function getPaymentsMode(rawMode: string | undefined = process.env.PAYMENTS_MODE): PaymentsMode {
  const normalized = (rawMode ?? 'test').trim().toLowerCase();
  return normalized === 'live' ? 'live' : 'test';
}

export function getTestPhoneAllowlist(
  rawAllowlist: string | undefined = process.env.TEST_PHONE_ALLOWLIST
): Set<string> {
  const source =
    rawAllowlist !== undefined && rawAllowlist.trim().length > 0
      ? rawAllowlist
      : DEFAULT_TEST_PHONE_ALLOWLIST;
  const set = new Set<string>();
  for (const part of source.split(',')) {
    const cleaned = part.trim().replace(/\s+/g, '');
    if (cleaned) set.add(cleaned);
  }
  return set;
}

export function extractHostname(rawHostHeader: string | undefined): string {
  if (!rawHostHeader) return '';
  // Take first value if comma-separated X-Forwarded-Host
  const first = rawHostHeader.split(',')[0]?.trim().toLowerCase() ?? '';
  if (!first) return '';
  if (first.startsWith('[')) {
    // IPv6 host like [::1]:3000
    const endBracket = first.indexOf(']');
    return endBracket > 0 ? first.slice(1, endBracket) : first;
  }
  return first.split(':')[0] ?? '';
}

/**
 * Preview/dev hosts permitted for test-unlock when PAYMENTS_MODE=test:
 * localhost, 127.0.0.1, ::1, and AI Studio preview hosts (ais-dev-*.run.app, ais-pre-*.run.app).
 */
export function isPreviewOrDevHost(rawHostHeader: string | undefined): boolean {
  const hostname = extractHostname(rawHostHeader);
  if (!hostname) return false;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') {
    return true;
  }
  return /^ais-(?:dev|pre)-[a-z0-9-]+(?:\.[a-z0-9-]+)?\.run\.app$/i.test(hostname);
}

export interface TestUnlockEligibilityInput {
  paymentsModeRaw?: string;
  hostHeader?: string;
  phoneNumber?: string | null;
  testPhoneAllowlistRaw?: string;
}

export interface TestUnlockEligibilityResult {
  allowed: boolean;
  reason: string | null;
  matchedBy?: 'preview_host' | 'phone_allowlist';
}

/**
 * Pure gating check for POST /api/orders/test-unlock.
 * Allowed ONLY when:
 *   PAYMENTS_MODE === "test"
 *   AND (host is a preview/dev host OR phone is in TEST_PHONE_ALLOWLIST).
 */
export function evaluateTestUnlockEligibility(
  input: TestUnlockEligibilityInput
): TestUnlockEligibilityResult {
  const rawMode = (input.paymentsModeRaw ?? 'test').trim().toLowerCase();
  if (rawMode !== 'test') {
    return {
      allowed: false,
      reason: 'Test unlock is disabled because PAYMENTS_MODE is not "test".',
    };
  }

  if (isPreviewOrDevHost(input.hostHeader)) {
    return {
      allowed: true,
      reason: null,
      matchedBy: 'preview_host',
    };
  }

  const allowlist = getTestPhoneAllowlist(input.testPhoneAllowlistRaw);
  const normalizedPhone = (input.phoneNumber ?? '').trim().replace(/\s+/g, '');
  if (normalizedPhone && allowlist.has(normalizedPhone)) {
    return {
      allowed: true,
      reason: null,
      matchedBy: 'phone_allowlist',
    };
  }

  return {
    allowed: false,
    reason:
      'Test unlock is only available on preview/dev hosts or for allowlisted test phone numbers.',
  };
}

export function isValidClarityProduct(value: unknown): value is ClarityProductKey {
  return value === 'clarity_pack' || value === 'clarity_pack_call' || value === 'guide_call';
}

export async function createTestUnlockOrderAndEntitlement(
  uid: string,
  product: ClarityProductKey
): Promise<{
  order: OrderRecord;
  entitlement: EntitlementRecord;
  persistedToFirestore: boolean;
}> {
  const catalog = CLARITY_PRODUCTS[product];
  const existing = await getUserEntitlement(uid);
  const nowIso = new Date().toISOString();
  const orderId = `ord_test_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  const order: OrderRecord = {
    id: orderId,
    uid,
    product,
    amount: catalog.amount,
    mode: 'TEST',
    status: 'paid_test',
    createdAt: nowIso,
  };

  const entitlement: EntitlementRecord = {
    uid,
    clarityPack: Boolean(existing?.clarityPack || product !== 'guide_call'),
    guideCallIncluded: Boolean(existing?.guideCallIncluded || catalog.includesGuideCall),
    product:
      existing?.clarityPack && product === 'guide_call'
        ? 'clarity_pack_call'
        : product,
    activeOrderId: orderId,
    mode: 'TEST',
    grantedAt: existing?.grantedAt ?? nowIso,
    updatedAt: nowIso,
  };

  ordersMemoryStore.set(orderId, order);
  entitlementsMemoryStore.set(uid, entitlement);

  let persistedToFirestore = false;
  try {
    const db = getAdminDb();
    const batch = db.batch();
    batch.set(db.collection('orders').doc(orderId), order);
    batch.set(db.collection('entitlements').doc(uid), entitlement, {merge: false});
    await batch.commit();
    persistedToFirestore = true;
  } catch {
    // Preview sandbox SA may lack roles/datastore.user; in-memory state keeps preview flow working
    persistedToFirestore = false;
  }

  return {order, entitlement, persistedToFirestore};
}

export async function getUserEntitlement(uid: string): Promise<EntitlementRecord | null> {
  try {
    const db = getAdminDb();
    const snap = await db.collection('entitlements').doc(uid).get();
    if (snap.exists) {
      const data = snap.data() as EntitlementRecord;
      entitlementsMemoryStore.set(uid, data);
      return data;
    }
  } catch {
    // Graceful fallback to memory store in preview
  }

  return entitlementsMemoryStore.get(uid) ?? null;
}

export async function listAllOrders(): Promise<OrderRecord[]> {
  const merged = new Map<string, OrderRecord>();
  for (const ord of ordersMemoryStore.values()) {
    merged.set(ord.id, ord);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('orders').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as OrderRecord;
      const id = data.id || docSnap.id;
      const rec = {...data, id};
      merged.set(id, rec);
      ordersMemoryStore.set(id, rec);
    }
  } catch {
    // Graceful fallback to memory store
  }
  return Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listUserOrders(uid: string): Promise<OrderRecord[]> {
  const all = await listAllOrders();
  return all.filter((ord) => ord.uid === uid);
}

export async function deleteUserOrdersAndEntitlements(uid: string): Promise<void> {
  entitlementsMemoryStore.delete(uid);
  for (const [id, ord] of ordersMemoryStore.entries()) {
    if (ord.uid === uid) ordersMemoryStore.delete(id);
  }
  try {
    const db = getAdminDb();
    await db.collection('entitlements').doc(uid).delete();
    const ordersSnap = await db.collection('orders').where('uid', '==', uid).get();
    if (!ordersSnap.empty) {
      const batch = db.batch();
      ordersSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch {
    // Best-effort cleanup
  }
}

export function resetOrdersMemoryForTest(): void {
  ordersMemoryStore.clear();
  entitlementsMemoryStore.clear();
}
