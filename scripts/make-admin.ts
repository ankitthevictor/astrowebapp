/**
 * Admin-only seed script to grant Firebase Auth custom claims (`admin` or `guide`)
 * and write the corresponding `admins/{uid}` document in the app's named Firestore database.
 *
 * Usage:
 *   npx tsx scripts/make-admin.ts --phone +919999999999
 *   npx tsx scripts/make-admin.ts --uid <firebase-uid> --role guide
 */
import fs from 'fs';
import path from 'path';
import {applicationDefault, getApps, initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';

interface AppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function parseArgs(argv: string[]): {phone?: string; uid?: string; role: 'admin' | 'guide'} {
  let phone: string | undefined;
  let uid: string | undefined;
  let role: 'admin' | 'guide' = 'admin';

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--phone' && argv[i + 1]) {
      phone = argv[++i].trim();
    } else if (arg === '--uid' && argv[i + 1]) {
      uid = argv[++i].trim();
    } else if (arg === '--role' && argv[i + 1]) {
      const val = argv[++i].trim().toLowerCase();
      if (val === 'guide' || val === 'admin') {
        role = val;
      }
    }
  }
  return {phone, uid, role};
}

async function main(): Promise<void> {
  const {phone, uid: rawUid, role} = parseArgs(process.argv.slice(2));
  if (!phone && !rawUid) {
    console.error(
      'Usage: npx tsx scripts/make-admin.ts --phone +919999999999 [--role admin|guide]\n' +
        '   or: npx tsx scripts/make-admin.ts --uid <uid> [--role admin|guide]'
    );
    process.exit(1);
  }

  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8')) as AppletConfig;

  const app =
    getApps()[0] ??
    initializeApp({
      credential: applicationDefault(),
      projectId: config.projectId,
    });

  const auth = getAuth(app);
  const userRecord = rawUid
    ? await auth.getUser(rawUid)
    : await auth.getUserByPhoneNumber(phone!);

  const claims =
    role === 'admin'
      ? {role: 'admin', admin: true, guide: true}
      : {role: 'guide', guide: true};

  await auth.setCustomUserClaims(userRecord.uid, claims);

  if (role === 'admin') {
    const db =
      config.firestoreDatabaseId && config.firestoreDatabaseId !== '(default)'
        ? getFirestore(app, config.firestoreDatabaseId)
        : getFirestore(app);

    await db
      .collection('admins')
      .doc(userRecord.uid)
      .set(
        {
          uid: userRecord.uid,
          role: 'admin',
          grantedAt: new Date().toISOString(),
        },
        {merge: true}
      );
  }

  console.log(
    `Granted role="${role}" to uid=${userRecord.uid} (${userRecord.phoneNumber ?? 'no phone'}) in project ${config.projectId}.`
  );
  console.log('Ask the user to sign out and sign in again (or refresh their ID token) to receive the new custom claims.');
}

main().catch((err) => {
  console.error('Failed to grant role:', err instanceof Error ? err.message : err);
  process.exit(1);
});
