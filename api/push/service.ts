import crypto from 'crypto';
import {getMessaging} from 'firebase-admin/messaging';
import type {FcmTokenRecord, PushConfigResponse} from '../../src/types/ops.ts';
import {getAdminApp, getAdminDb} from '../firebaseAdmin.ts';

const fcmTokensMemoryStore = new Map<string, FcmTokenRecord>();

export const DAILY_NOTE_PUSH_TITLE = 'Divtara';
export const DAILY_NOTE_PUSH_BODY = 'Your note for today is ready';

/**
 * Timing-safe verification of the X-Job-Secret header against process.env.JOB_SECRET.
 */
export function verifyJobSecret(
  headerValue: string | string[] | undefined,
  envSecret: string | undefined = process.env.JOB_SECRET
): {ok: true} | {ok: false; statusCode: 401 | 503; error: string} {
  const expected = (envSecret ?? '').trim();
  if (!expected) {
    return {
      ok: false,
      statusCode: 503,
      error: 'JOB_SECRET is not configured on the server.',
    };
  }

  const provided = (Array.isArray(headerValue) ? headerValue[0] : headerValue ?? '').trim();
  if (!provided) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Missing X-Job-Secret header.',
    };
  }

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Invalid X-Job-Secret header.',
    };
  }

  return {ok: true};
}

export function getPushClientConfig(
  rawVapidKey: string | undefined = process.env.FCM_VAPID_KEY
): PushConfigResponse {
  const vapidKey = (rawVapidKey ?? '').trim();
  if (!vapidKey) {
    return {enabled: false, vapidKey: null};
  }
  return {enabled: true, vapidKey};
}

export function hashFcmTokenId(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);
}

export async function saveUserFcmToken(
  uid: string,
  tokenRaw: string,
  userAgent = ''
): Promise<{record: FcmTokenRecord; persistedToFirestore: boolean}> {
  const token = tokenRaw.trim();
  if (token.length < 20 || token.length > 512) {
    throw new Error('Invalid FCM registration token.');
  }

  const id = hashFcmTokenId(token);
  const nowIso = new Date().toISOString();
  const record: FcmTokenRecord = {
    id,
    uid,
    token,
    userAgent: userAgent.trim().slice(0, 180),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  fcmTokensMemoryStore.set(`${uid}:${id}`, record);

  let persistedToFirestore = false;
  try {
    const db = getAdminDb();
    await db
      .collection('users')
      .doc(uid)
      .collection('fcmTokens')
      .doc(id)
      .set(record, {merge: true});
    persistedToFirestore = true;
  } catch {
    persistedToFirestore = false;
  }

  return {record, persistedToFirestore};
}

export async function deleteUserFcmTokens(uid: string): Promise<void> {
  for (const [key, rec] of fcmTokensMemoryStore.entries()) {
    if (rec.uid === uid) fcmTokensMemoryStore.delete(key);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('users').doc(uid).collection('fcmTokens').get();
    for (const docSnap of snap.docs) {
      await docSnap.ref.delete();
    }
  } catch {
    // Best-effort cleanup
  }
}

export async function collectAllFcmTokens(): Promise<FcmTokenRecord[]> {
  const deduped = new Map<string, FcmTokenRecord>();
  for (const rec of fcmTokensMemoryStore.values()) {
    deduped.set(rec.token, rec);
  }

  try {
    const db = getAdminDb();
    const snap = await db.collectionGroup('fcmTokens').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Partial<FcmTokenRecord>;
      if (typeof data.token === 'string' && data.token.length >= 20) {
        const rec: FcmTokenRecord = {
          id: data.id || docSnap.id,
          uid: data.uid || docSnap.ref.parent.parent?.id || '',
          token: data.token,
          userAgent: typeof data.userAgent === 'string' ? data.userAgent : '',
          createdAt: typeof data.createdAt === 'string' ? data.createdAt : '',
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
        };
        deduped.set(rec.token, rec);
      }
    }
  } catch {
    // Graceful fallback to memory mirror
  }

  return Array.from(deduped.values());
}

export async function sendDailyNotePushJob(): Promise<{
  totalTokens: number;
  successCount: number;
  failureCount: number;
  prunedInvalidCount: number;
  warning: string | null;
}> {
  const records = await collectAllFcmTokens();
  if (records.length === 0) {
    return {
      totalTokens: 0,
      successCount: 0,
      failureCount: 0,
      prunedInvalidCount: 0,
      warning: null,
    };
  }

  let successCount = 0;
  let failureCount = 0;
  let prunedInvalidCount = 0;
  let warning: string | null = null;

  try {
    const messaging = getMessaging(getAdminApp());
    // FCM multicast limit is 500 tokens per batch
    for (let i = 0; i < records.length; i += 500) {
      const chunk = records.slice(i, i + 500);
      const res = await messaging.sendEachForMulticast({
        tokens: chunk.map((r) => r.token),
        notification: {
          title: DAILY_NOTE_PUSH_TITLE,
          body: DAILY_NOTE_PUSH_BODY,
        },
        webpush: {
          notification: {
            title: DAILY_NOTE_PUSH_TITLE,
            body: DAILY_NOTE_PUSH_BODY,
            icon: '/pwa-192x192.png',
          },
          fcmOptions: {
            link: '/',
          },
        },
      });
      successCount += res.successCount;
      failureCount += res.failureCount;

      // Prune unregistered/invalid tokens
      const invalidIndices = res.responses
        .map((r, idx) => ({r, idx}))
        .filter(
          ({r}) =>
            !r.success &&
            (r.error?.code === 'messaging/registration-token-not-registered' ||
              r.error?.code === 'messaging/invalid-registration-token')
        );

      for (const {idx} of invalidIndices) {
        const rec = chunk[idx];
        prunedInvalidCount++;
        fcmTokensMemoryStore.delete(`${rec.uid}:${rec.id}`);
        if (rec.uid && rec.id) {
          try {
            await getAdminDb()
              .collection('users')
              .doc(rec.uid)
              .collection('fcmTokens')
              .doc(rec.id)
              .delete();
          } catch {
            // Best-effort prune
          }
        }
      }
    }
  } catch (err) {
    warning = err instanceof Error ? err.message : 'FCM multicast send failed.';
    failureCount = records.length - successCount;
  }

  return {
    totalTokens: records.length,
    successCount,
    failureCount,
    prunedInvalidCount,
    warning,
  };
}

export function resetFcmTokensMemoryForTest(): void {
  fcmTokensMemoryStore.clear();
}
