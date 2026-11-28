import {getMessaging, getToken, isSupported} from 'firebase/messaging';
import {doc, setDoc} from 'firebase/firestore';
import {api} from './api';
import {app, db} from './firebase';

const OPEN_COUNT_PREFIX = 'divtara_daily_note_opens_';
const DISMISS_PREFIX = 'divtara_daily_push_dismissed_';

function storageKey(prefix: string, uid: string | null): string {
  return `${prefix}${uid || 'anon'}`;
}

export function getDailyNoteOpenCount(uid: string | null): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(storageKey(OPEN_COUNT_PREFIX, uid));
    const n = Number.parseInt(raw ?? '0', 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function incrementDailyNoteOpenCount(uid: string | null): number {
  const next = getDailyNoteOpenCount(uid) + 1;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(OPEN_COUNT_PREFIX, uid), String(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function isPushPromptDismissed(uid: string | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(storageKey(DISMISS_PREFIX, uid)) === '1';
  } catch {
    return false;
  }
}

export function dismissPushPrompt(uid: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(DISMISS_PREFIX, uid), '1');
  } catch {
    // Ignore
  }
}

export function isBrowserPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserPushSupported()) return 'unsupported';
  return Notification.permission;
}

async function sha256Hex32(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

export async function enableDailyNotePush(
  uid: string,
  vapidKey: string,
  idToken: string
): Promise<{ok: true; token: string} | {ok: false; error: string}> {
  if (!vapidKey.trim()) {
    return {ok: false, error: 'Push notifications are not configured yet.'};
  }
  if (!isBrowserPushSupported()) {
    return {ok: false, error: 'This browser does not support web push notifications.'};
  }

  try {
    const supported = await isSupported();
    if (!supported) {
      return {ok: false, error: 'Notifications are not supported in this browser context.'};
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        ok: false,
        error: 'Notifications were not enabled. You can turn them on anytime in browser settings.',
      };
    }

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/firebase-cloud-messaging-push-scope',
    });

    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: vapidKey.trim(),
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return {ok: false, error: 'Could not obtain a notification token from this browser.'};
    }

    const userAgent = navigator.userAgent.slice(0, 180);
    const res = await api.registerPushToken(token, userAgent, idToken);

    // Also mirror via owner-only Firestore client SDK in case preview Admin SA lacks write IAM
    if (!res.persistedToFirestore) {
      try {
        const tokenId = res.record?.id || (await sha256Hex32(token));
        const nowIso = new Date().toISOString();
        await setDoc(
          doc(db, 'users', uid, 'fcmTokens', tokenId),
          {
            id: tokenId,
            uid,
            token,
            userAgent,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          {merge: true}
        );
      } catch {
        // Best-effort client mirror
      }
    }

    return {ok: true, token};
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to enable notifications right now.',
    };
  }
}
