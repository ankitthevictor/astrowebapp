import {readFileSync} from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {getApps, initializeApp, type App} from 'firebase-admin/app';
import {getAuth, type DecodedIdToken} from 'firebase-admin/auth';
import {getFirestore, type Firestore} from 'firebase-admin/firestore';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.resolve(__dirname, '../firebase-applet-config.json');
export const firebaseAppletConfig = JSON.parse(
  readFileSync(configPath, 'utf8')
) as FirebaseAppletConfig;

const ADMIN_EMAIL = 'ankit.iitv@gmail.com';

let adminApp: App | null = null;
let adminDb: Firestore | null = null;

// Dev-only in-memory admin elevation set when preview SA lacks Firebase Auth IAM
const devElevatedAdminUids = new Set<string>();

export function getAdminApp(): App {
  if (!adminApp) {
    const existing = getApps();
    adminApp =
      existing.length > 0
        ? existing[0]
        : initializeApp({
            projectId: firebaseAppletConfig.projectId,
          });
  }
  return adminApp;
}

export function getAdminDb(): Firestore {
  if (!adminDb) {
    const app = getAdminApp();
    adminDb = firebaseAppletConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseAppletConfig.firestoreDatabaseId)
      : getFirestore(app);
  }
  return adminDb;
}

export async function verifyBearerToken(
  authHeader: string | undefined
): Promise<DecodedIdToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    return await getAuth(getAdminApp()).verifyIdToken(token);
  } catch {
    return null;
  }
}

export function markDevAdminUid(uid: string): void {
  if (isDevEnvironment()) {
    devElevatedAdminUids.add(uid);
  }
}

export function isAdminToken(decoded: DecodedIdToken | null): boolean {
  if (!decoded) return false;
  if (decoded.role === 'admin' || decoded.admin === true) {
    return true;
  }
  if (decoded.email === ADMIN_EMAIL && decoded.email_verified === true) {
    return true;
  }
  if (isDevEnvironment() && devElevatedAdminUids.has(decoded.uid)) {
    return true;
  }
  return false;
}

export function isGuideToken(decoded: DecodedIdToken | null): boolean {
  if (!decoded) return false;
  return decoded.role === 'guide' || decoded.guide === true;
}

export function isGuideOrAdminToken(decoded: DecodedIdToken | null): boolean {
  return isAdminToken(decoded) || isGuideToken(decoded);
}

export function isDevEnvironment(): boolean {
  return process.env.NODE_ENV !== 'production';
}
