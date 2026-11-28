import {deleteUser, signOut} from 'firebase/auth';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {INDIAN_CITIES} from '../../data/indianCities';
import type {BirthPlace, FirestoreUserProfile} from '../types/divtara';
import {OperationType, auth, db, handleFirestoreError} from './firebase';
import {CONSENT_POLICY_VERSION, type SanitizedProfileFields} from './validation';

const USER_SUBCOLLECTIONS = ['consentLogs', 'dailyNotes', 'plans', 'asks', 'fcmTokens'] as const;

function timestampToIso(value: unknown): string | null {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return null;
}

function mapDocToProfile(uid: string, raw: Record<string, unknown>): FirestoreUserProfile {
  const consentRaw = (raw.consent ?? {}) as Record<string, unknown>;
  return {
    uid,
    phone: typeof raw.phone === 'string' ? raw.phone : '',
    name: typeof raw.name === 'string' ? raw.name : undefined,
    birthDate: typeof raw.birthDate === 'string' ? raw.birthDate : undefined,
    birthTime:
      typeof raw.birthTime === 'string' || raw.birthTime === null
        ? (raw.birthTime as string | null)
        : undefined,
    timeConfidence:
      raw.timeConfidence === 'exact' ||
      raw.timeConfidence === 'approximate' ||
      raw.timeConfidence === 'unknown'
        ? raw.timeConfidence
        : undefined,
    birthPlace:
      raw.birthPlace && typeof raw.birthPlace === 'object'
        ? (raw.birthPlace as BirthPlace)
        : undefined,
    situation:
      typeof raw.situation === 'string'
        ? (raw.situation as FirestoreUserProfile['situation'])
        : undefined,
    contextAnswers: Array.isArray(raw.contextAnswers)
      ? (raw.contextAnswers as number[])
      : undefined,
    note: typeof raw.note === 'string' ? raw.note : undefined,
    consent: {
      isOver18: true,
      acceptedDataUse: true,
      policyVersion:
        typeof consentRaw.policyVersion === 'string'
          ? consentRaw.policyVersion
          : CONSENT_POLICY_VERSION,
      acceptedAt: timestampToIso(consentRaw.acceptedAt),
    },
    onboardingCompleted: raw.onboardingCompleted === true,
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function fetchUserProfile(uid: string): Promise<FirestoreUserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapDocToProfile(uid, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserConsent(
  uid: string,
  phone: string
): Promise<FirestoreUserProfile> {
  const userPath = `users/${uid}`;
  const existing = await fetchUserProfile(uid);
  if (existing && existing.consent.isOver18 && existing.consent.acceptedDataUse) {
    return existing;
  }

  try {
    await setDoc(doc(db, 'users', uid), {
      uid,
      phone,
      consent: {
        isOver18: true,
        acceptedDataUse: true,
        policyVersion: CONSENT_POLICY_VERSION,
        acceptedAt: serverTimestamp(),
      },
      onboardingCompleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  const logPath = `users/${uid}/consentLogs`;
  try {
    await addDoc(collection(db, 'users', uid, 'consentLogs'), {
      uid,
      isOver18: true,
      acceptedDataUse: true,
      policyVersion: CONSENT_POLICY_VERSION,
      acceptedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, logPath);
  }

  const created = await fetchUserProfile(uid);
  if (!created) {
    throw new Error('Could not read saved consent profile.');
  }
  return created;
}

export function buildOnboardingUpdatePayload(fields: SanitizedProfileFields) {
  return {
    name: fields.name,
    birthDate: fields.birthDate,
    birthTime: fields.birthTime,
    timeConfidence: fields.timeConfidence,
    birthPlace: fields.birthPlace,
    situation: fields.situation,
    contextAnswers: fields.contextAnswers,
    note: fields.note,
    onboardingCompleted: true,
    updatedAt: serverTimestamp(),
  };
}

export function buildProfileEditPayload(fields: SanitizedProfileFields) {
  return {
    name: fields.name,
    birthDate: fields.birthDate,
    birthTime: fields.birthTime,
    timeConfidence: fields.timeConfidence,
    birthPlace: fields.birthPlace,
    situation: fields.situation,
    contextAnswers: fields.contextAnswers,
    note: fields.note,
    updatedAt: serverTimestamp(),
  };
}

export async function saveOnboardingProfile(
  uid: string,
  fields: SanitizedProfileFields
): Promise<FirestoreUserProfile> {
  const path = `users/${uid}`;
  try {
    await setDoc(doc(db, 'users', uid), buildOnboardingUpdatePayload(fields), {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const updated = await fetchUserProfile(uid);
  if (!updated) {
    throw new Error('Could not read saved profile.');
  }
  return updated;
}

export async function updateUserProfile(
  uid: string,
  fields: SanitizedProfileFields
): Promise<FirestoreUserProfile> {
  const path = `users/${uid}`;
  try {
    await setDoc(doc(db, 'users', uid), buildProfileEditPayload(fields), {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const updated = await fetchUserProfile(uid);
  if (!updated) {
    throw new Error('Could not read updated profile.');
  }
  return updated;
}

export async function searchFirestoreCities(rawQuery: string): Promise<BirthPlace[]> {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 2 || !auth.currentUser) return [];

  const path = 'cities';
  try {
    const citiesQuery = query(
      collection(db, 'cities'),
      where('searchName', '>=', q),
      where('searchName', '<=', `${q}\uf8ff`),
      limit(8)
    );
    const snap = await getDocs(citiesQuery);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        city: String(data.name ?? ''),
        state: String(data.state ?? ''),
        country: String(data.country ?? 'India'),
        lat: Number(data.lat ?? 0),
        lng: Number(data.lng ?? 0),
        source: 'cities' as const,
      };
    });
  } catch (error) {
    // Log structured Firestore error info but fall back gracefully to server-side catalog/Nominatim
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      return [];
    }
  }
}

export async function seedCitiesCollectionIfAdmin(): Promise<number> {
  const user = auth.currentUser;
  if (!user) return 0;
  const token = await user.getIdTokenResult();
  const isAdminClaim =
    token.claims.role === 'admin' ||
    token.claims.admin === true ||
    (user.email === 'ankit.iitv@gmail.com' && user.emailVerified);
  if (!isAdminClaim) return 0;

  try {
    const existingSnap = await getDocs(query(collection(db, 'cities'), limit(1)));
    if (!existingSnap.empty) return 0;

    let written = 0;
    const chunkSize = 100;
    for (let i = 0; i < INDIAN_CITIES.length; i += chunkSize) {
      const batch = writeBatch(db);
      const slice = INDIAN_CITIES.slice(i, i + chunkSize);
      for (const city of slice) {
        batch.set(doc(db, 'cities', city.id), {
          name: city.name,
          searchName: city.searchName,
          state: city.state,
          country: city.country,
          lat: city.lat,
          lng: city.lng,
        });
        written += 1;
      }
      await batch.commit();
    }
    return written;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'cities');
  }
}

export function needsRecentLoginForDeletion(): boolean {
  const user = auth.currentUser;
  if (!user?.metadata.lastSignInTime) return false;
  const lastSignInMs = Date.parse(user.metadata.lastSignInTime);
  if (!Number.isFinite(lastSignInMs)) return false;
  // Firebase requires recent login within ~5 minutes to delete an auth account
  return Date.now() - lastSignInMs > 4.5 * 60 * 1000;
}

export async function deleteAllUserData(uid: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error('You must be signed in to delete your data.');
  }

  for (const sub of USER_SUBCOLLECTIONS) {
    const subPath = `users/${uid}/${sub}`;
    try {
      const subQuery = query(
        collection(db, 'users', uid, sub),
        where('uid', '==', uid)
      );
      const snap = await getDocs(subQuery);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, subPath);
    }
  }

  const userPath = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }

  try {
    await deleteUser(currentUser);
  } catch {
    // If Firebase Auth requires recent login before deleting the auth record,
    // still sign out cleanly after all Firestore data has been erased.
    await signOut(auth);
  }
}
