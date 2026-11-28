import {FieldValue} from 'firebase-admin/firestore';
import type {ChartResult} from '../../src/types/chart.ts';
import {getAdminDb, isAdminToken, verifyBearerToken} from '../firebaseAdmin.ts';

export {isAdminToken, verifyBearerToken};

const MAX_MEMORY_CACHE_ENTRIES = 200;

// In-memory cache fallback if Admin Firestore IAM is not yet granted in preview
const memoryCache = new Map<string, {inputHash: string; chart: ChartResult}>();

export type CacheSource = 'firestore' | 'memory' | 'computed';

export async function getCachedUserChart(
  uid: string,
  expectedInputHash: string
): Promise<{chart: ChartResult; source: CacheSource} | null> {
  // Check Firestore charts/{uid} in the named database first
  try {
    const db = getAdminDb();
    const snap = await db.collection('charts').doc(uid).get();
    if (snap.exists) {
      const data = snap.data();
      if (data && data.inputHash === expectedInputHash && data.chart) {
        const chart = data.chart as ChartResult;
        setMemoryCache(uid, expectedInputHash, chart);
        return {chart, source: 'firestore'};
      }
    }
  } catch {
    // Gracefully fall back to memory cache when Admin Firestore IAM is unavailable in preview
  }

  const mem = memoryCache.get(uid);
  if (mem && mem.inputHash === expectedInputHash) {
    return {chart: mem.chart, source: 'memory'};
  }

  return null;
}

export async function getAnyCachedUserChart(uid: string): Promise<ChartResult | null> {
  try {
    const db = getAdminDb();
    const snap = await db.collection('charts').doc(uid).get();
    if (snap.exists) {
      const data = snap.data();
      if (data && data.chart) {
        const chart = data.chart as ChartResult;
        setMemoryCache(uid, chart.inputHash, chart);
        return chart;
      }
    }
  } catch {
    // Fall back to memory cache
  }

  const mem = memoryCache.get(uid);
  return mem ? mem.chart : null;
}

function setMemoryCache(uid: string, inputHash: string, chart: ChartResult): void {
  if (memoryCache.size >= MAX_MEMORY_CACHE_ENTRIES && !memoryCache.has(uid)) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
  memoryCache.set(uid, {inputHash, chart});
}

export async function saveUserChartCache(
  uid: string,
  chart: ChartResult
): Promise<{persistedToFirestore: boolean}> {
  setMemoryCache(uid, chart.inputHash, chart);

  try {
    const db = getAdminDb();
    await db
      .collection('charts')
      .doc(uid)
      .set(
        {
          uid,
          engineVersion: chart.engineVersion,
          inputHash: chart.inputHash,
          asOfDate: chart.asOfDate,
          chart,
          chartFacts: chart.chartFacts,
          updatedAt: FieldValue.serverTimestamp(),
        },
        {merge: false}
      );
    return {persistedToFirestore: true};
  } catch {
    // Preview sandbox SA may lack roles/datastore.user on the target project;
    // memory cache remains active and never fails the user request.
    return {persistedToFirestore: false};
  }
}

export async function deleteUserChartCache(uid: string): Promise<void> {
  memoryCache.delete(uid);
  try {
    const db = getAdminDb();
    await db.collection('charts').doc(uid).delete();
  } catch {
    // Best-effort cleanup if Firestore Admin IAM is not granted in preview
  }
}
