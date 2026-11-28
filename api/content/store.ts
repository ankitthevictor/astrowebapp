import crypto from 'crypto';
import type {
  AnyContentRow,
  AskChipRow,
  ContentBundle,
  ContentCollectionName,
  ContextQuestionRow,
  DailyNoteRow,
  FitLineRow,
  PlaybookRow,
  RatingArea,
  RatingsRuleRow,
  SituationRow,
  TarotRow,
} from '../../src/types/content.ts';
import {CONTENT_COLLECTIONS} from '../../src/types/content.ts';
import type {GlanceMetric, RangeKey, SituationKey} from '../../src/types/divtara.ts';
import {getAdminDb} from '../firebaseAdmin.ts';
import {buildSeedContentBundle} from './seedData.ts';
import {validateContentRow} from './validation.ts';

export const CONTENT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export interface ContentCacheState {
  bundle: ContentBundle;
  loadedAt: number;
  storageMode: 'firestore' | 'memory';
  lastFirestoreError: string | null;
}

let cacheState: ContentCacheState | null = null;
let memoryOverlay: ContentBundle | null = null;

function ensureMemoryOverlay(): ContentBundle {
  if (!memoryOverlay) {
    memoryOverlay = buildSeedContentBundle();
  }
  return memoryOverlay;
}

function isUsableStatus(status: string | undefined): boolean {
  // During MVP, seeded rows start as DRAFT. Serve ACTIVE and DRAFT, excluding INACTIVE.
  return status !== 'INACTIVE';
}

function preferActive<T extends {status: string}>(rows: T[]): T[] {
  const usable = rows.filter((r) => isUsableStatus(r.status));
  return usable.sort((a, b) => {
    if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
    if (b.status === 'ACTIVE' && a.status !== 'ACTIVE') return 1;
    return 0;
  });
}

async function seedMissingToFirestore(
  seedBundle: ContentBundle
): Promise<{seededCount: number; persisted: boolean; error: string | null}> {
  try {
    const db = getAdminDb();
    let seededCount = 0;

    for (const colName of CONTENT_COLLECTIONS) {
      const snap = await db.collection(colName).get();
      const existingIds = new Set(snap.docs.map((d) => d.id));
      const missing = (seedBundle[colName] as AnyContentRow[]).filter(
        (row) => !existingIds.has(row.id)
      );

      // Commit in Firestore batches of up to 400 documents
      for (let i = 0; i < missing.length; i += 400) {
        const chunk = missing.slice(i, i + 400);
        const batch = db.batch();
        const nowIso = new Date().toISOString();
        for (const row of chunk) {
          const docRef = db.collection(colName).doc(row.id);
          batch.set(docRef, {...row, updatedAt: row.updatedAt ?? nowIso});
          seededCount++;
        }
        await batch.commit();
      }
    }

    return {seededCount, persisted: true, error: null};
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Firestore unavailable';
    return {seededCount: 0, persisted: false, error: message};
  }
}

async function loadBundleFromFirestore(): Promise<{
  bundle: ContentBundle;
  storageMode: 'firestore' | 'memory';
  lastFirestoreError: string | null;
}> {
  const seedBundle = buildSeedContentBundle();

  try {
    const db = getAdminDb();
    const loaded = {} as ContentBundle;
    let totalDocs = 0;

    for (const colName of CONTENT_COLLECTIONS) {
      const snap = await db.collection(colName).get();
      totalDocs += snap.size;
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      })) as AnyContentRow[];
      (loaded as Record<ContentCollectionName, AnyContentRow[]>)[colName] = rows;
    }

    // Auto-seed Firestore on first boot if any collection is empty
    const hasEmptyCollection = CONTENT_COLLECTIONS.some((c) => loaded[c].length === 0);
    if (totalDocs === 0 || hasEmptyCollection) {
      const seedRes = await seedMissingToFirestore(seedBundle);
      if (seedRes.persisted) {
        for (const colName of CONTENT_COLLECTIONS) {
          const snap = await db.collection(colName).get();
          const rows = snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
          })) as AnyContentRow[];
          (loaded as Record<ContentCollectionName, AnyContentRow[]>)[colName] = rows;
        }
      }
    }

    memoryOverlay = loaded;
    return {bundle: loaded, storageMode: 'firestore', lastFirestoreError: null};
  } catch (err) {
    // Graceful fallback to seeded in-memory content store when preview sandbox SA lacks IAM
    const fallback = ensureMemoryOverlay();
    return {
      bundle: fallback,
      storageMode: 'memory',
      lastFirestoreError: err instanceof Error ? err.message : 'Firestore read unavailable',
    };
  }
}

/**
 * Returns the cached content bundle, refreshing from Firestore if expired (> 10 minutes).
 */
export async function getContentBundle(forceReload = false): Promise<ContentCacheState> {
  const now = Date.now();
  if (!forceReload && cacheState && now - cacheState.loadedAt < CONTENT_CACHE_TTL_MS) {
    return cacheState;
  }

  const res = await loadBundleFromFirestore();
  cacheState = {
    bundle: res.bundle,
    loadedAt: now,
    storageMode: res.storageMode,
    lastFirestoreError: res.lastFirestoreError,
  };
  return cacheState;
}

export async function reloadContentCache(): Promise<ContentCacheState> {
  return getContentBundle(true);
}

export async function seedMissingContent(): Promise<{
  seededCount: number;
  storageMode: 'firestore' | 'memory';
  error: string | null;
}> {
  const seedBundle = buildSeedContentBundle();
  const res = await seedMissingToFirestore(seedBundle);
  if (res.persisted) {
    await reloadContentCache();
    return {seededCount: res.seededCount, storageMode: 'firestore', error: null};
  }

  // Ensure memory overlay has any missing seed rows
  const mem = ensureMemoryOverlay();
  let added = 0;
  for (const colName of CONTENT_COLLECTIONS) {
    const existingIds = new Set((mem[colName] as AnyContentRow[]).map((r) => r.id));
    for (const row of seedBundle[colName] as AnyContentRow[]) {
      if (!existingIds.has(row.id)) {
        (mem[colName] as AnyContentRow[]).push({...row});
        added++;
      }
    }
  }
  cacheState = {
    bundle: mem,
    loadedAt: Date.now(),
    storageMode: 'memory',
    lastFirestoreError: res.error,
  };
  return {seededCount: added, storageMode: 'memory', error: res.error};
}

export async function upsertContentRow(
  collection: ContentCollectionName,
  rawRow: unknown
): Promise<{row: AnyContentRow; storageMode: 'firestore' | 'memory'}> {
  const validated = validateContentRow(collection, rawRow);

  // Update memory cache immediately
  const state = await getContentBundle(false);
  const list = state.bundle[collection] as AnyContentRow[];
  const idx = list.findIndex((item) => item.id === validated.id);
  if (idx >= 0) {
    list[idx] = validated;
  } else {
    list.push(validated);
  }

  // Persist to Firestore named database
  try {
    const db = getAdminDb();
    await db.collection(collection).doc(validated.id).set(validated, {merge: false});
    state.storageMode = 'firestore';
    state.lastFirestoreError = null;
    return {row: validated, storageMode: 'firestore'};
  } catch (err) {
    state.storageMode = 'memory';
    state.lastFirestoreError = err instanceof Error ? err.message : 'Firestore write unavailable';
    return {row: validated, storageMode: 'memory'};
  }
}

export async function setContentRowStatus(
  collection: ContentCollectionName,
  id: string,
  status: 'DRAFT' | 'ACTIVE' | 'INACTIVE'
): Promise<{row: AnyContentRow; storageMode: 'firestore' | 'memory'}> {
  const state = await getContentBundle(false);
  const list = state.bundle[collection] as AnyContentRow[];
  const existing = list.find((item) => item.id === id);
  if (!existing) {
    throw new Error(`Row "${id}" not found in ${collection}.`);
  }

  const updated: AnyContentRow = {
    ...existing,
    status,
    updatedAt: new Date().toISOString(),
  };
  const idx = list.findIndex((item) => item.id === id);
  list[idx] = updated;

  try {
    const db = getAdminDb();
    await db
      .collection(collection)
      .doc(id)
      .set({status, updatedAt: updated.updatedAt}, {merge: true});
    state.storageMode = 'firestore';
    state.lastFirestoreError = null;
    return {row: updated, storageMode: 'firestore'};
  } catch (err) {
    state.storageMode = 'memory';
    state.lastFirestoreError = err instanceof Error ? err.message : 'Firestore write unavailable';
    return {row: updated, storageMode: 'memory'};
  }
}

/**
 * Pure query helpers operating on a loaded ContentBundle (easily unit-tested).
 */
export function getActiveSituations(bundle: ContentBundle): SituationRow[] {
  return preferActive(bundle.situations).sort((a, b) => a.sort_order - b.sort_order);
}

export function getSituationRow(bundle: ContentBundle, sit: SituationKey): SituationRow {
  const active = getActiveSituations(bundle);
  return active.find((s) => s.key === sit) ?? active[0] ?? buildSeedContentBundle().situations[0];
}

export function getContextQuestionsForSituation(
  bundle: ContentBundle,
  sit: SituationKey
): ContextQuestionRow[] {
  return preferActive(bundle.context_questions.filter((q) => q.situation === sit)).sort(
    (a, b) => a.question_index - b.question_index
  );
}

export function getContextLabelsAndChips(
  bundle: ContentBundle,
  sit: SituationKey,
  ctx: number[]
): {
  userStatus: string;
  secondaryLabels: string[];
  chips: string[];
  pairs: {question: string; answer: string; chip: string}[];
} {
  const questions = getContextQuestionsForSituation(bundle, sit);
  const pairs = questions.map((q, idx) => {
    const chosenIdx = Math.max(0, Math.min(q.options.length - 1, ctx[idx] ?? q.default_option ?? 0));
    const opt = q.options[chosenIdx] ?? q.options[0];
    return {
      question: q.label,
      answer: opt?.label ?? '',
      chip: opt?.chip ?? opt?.label ?? '',
    };
  });

  return {
    userStatus: pairs[0]?.answer ?? '',
    secondaryLabels: pairs.slice(1).map((p) => p.chip),
    chips: pairs.map((p) => p.chip),
    pairs,
  };
}

export function getPlaybookForSituationStage(
  bundle: ContentBundle,
  sit: SituationKey,
  stage: string
): PlaybookRow {
  const candidates = preferActive(bundle.playbooks.filter((p) => p.situation === sit));
  const exact = candidates.find((p) => p.stage.toLowerCase() === stage.toLowerCase());
  return (
    exact ??
    candidates[0] ??
    buildSeedContentBundle().playbooks.find((p) => p.situation === sit)!
  );
}

export function pickDailyNoteForDate(
  bundle: ContentBundle,
  sit: SituationKey,
  isoDate: string
): DailyNoteRow {
  const candidates = preferActive(bundle.daily_notes.filter((d) => d.situation === sit));
  const pool =
    candidates.length > 0
      ? candidates
      : buildSeedContentBundle().daily_notes.filter((d) => d.situation === sit);

  const hash = crypto.createHash('sha256').update(`${sit}:${isoDate}`).digest();
  const index = hash.readUInt32BE(0) % pool.length;
  return pool[index];
}

export function getFitLineForSituationStatus(
  bundle: ContentBundle,
  sit: SituationKey,
  userStatus: string,
  contextChips: string[] = []
): string {
  const candidates = preferActive(bundle.fit_lines.filter((f) => f.situation === sit));
  const lowerStatus = userStatus.trim().toLowerCase();
  const lowerChips = new Set(contextChips.map((c) => c.trim().toLowerCase()));

  // First try exact match on user_status + sub_status (e.g. "Employed" + "Offer in hand")
  const subMatch = candidates.find(
    (f) =>
      f.user_status.toLowerCase() === lowerStatus &&
      f.sub_status &&
      lowerChips.has(f.sub_status.toLowerCase())
  );
  if (subMatch) return subMatch.line;

  // Next try exact match on user_status without sub_status
  const statusMatch = candidates.find(
    (f) => f.user_status.toLowerCase() === lowerStatus && !f.sub_status
  );
  if (statusMatch) return statusMatch.line;

  // Fallback to first matching situation row or calm default
  if (candidates[0]) return candidates[0].line;
  return 'Many readings make broad claims about your life. We start from the facts you gave us and read the chart around them.';
}

export function getAskChipsForSituation(bundle: ContentBundle, sit: SituationKey): string[] {
  return preferActive(bundle.ask_chips.filter((c) => c.situation === sit))
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => c.question);
}

export function evaluateRatingsForRange(
  bundle: ContentBundle,
  range: RangeKey,
  activeConditions: string[] = []
): GlanceMetric[] {
  const areas: {key: RatingArea; label: string}[] = [
    {key: 'career', label: 'Career'},
    {key: 'love', label: 'Love'},
    {key: 'money', label: 'Money'},
    {key: 'energy', label: 'Energy'},
  ];

  const conditionSet = new Set(activeConditions.map((c) => c.toLowerCase()));
  const defaultCond = `default_${range}`;

  return areas.map(({key, label}) => {
    const areaRules = preferActive(bundle.ratings_rules.filter((r) => r.area === key));

    // Match explicit transit condition for this range first
    const matchedCondition = areaRules.find(
      (r) =>
        (r.range ?? 'today') === range && conditionSet.has(r.transit_condition.toLowerCase())
    );
    if (matchedCondition) {
      return {area: label, score: matchedCondition.rating, text: matchedCondition.line};
    }

    // Match range default
    const matchedDefault = areaRules.find(
      (r) => r.transit_condition.toLowerCase() === defaultCond
    );
    if (matchedDefault) {
      return {area: label, score: matchedDefault.rating, text: matchedDefault.line};
    }

    const fallback = areaRules[0];
    return {
      area: label,
      score: fallback?.rating ?? 3,
      text: fallback?.line ?? 'Keep a steady, calm pace',
    };
  });
}

/**
 * Deterministically draws `count` unique tarot cards seeded by `userId + contextKey + date`
 * (per PROJECT_CONTEXT.md: seeded draws don't change on refresh).
 */
export function drawSeededTarotCards(
  bundle: ContentBundle,
  seedKey: string,
  count = 3
): TarotRow[] {
  const deck = preferActive(bundle.tarot);
  const pool = deck.length >= count ? [...deck] : [...buildSeedContentBundle().tarot];
  const drawn: TarotRow[] = [];

  for (let i = 0; i < count && pool.length > 0; i++) {
    const digest = crypto.createHash('sha256').update(`${seedKey}:${i}`).digest();
    const idx = digest.readUInt32BE(0) % pool.length;
    drawn.push(pool.splice(idx, 1)[0]);
  }
  return drawn;
}

/**
 * Resolves the active (or draft) WhatsApp template for a given trigger key.
 */
export function getWaTemplateForTrigger(
  bundle: ContentBundle,
  trigger: ContentBundle['waTemplates'][number]['trigger']
): ContentBundle['waTemplates'][number] {
  const candidates = preferActive(
    (bundle.waTemplates ?? []).filter((t) => t.trigger === trigger)
  );
  if (candidates[0]) return candidates[0];
  const seed = buildSeedContentBundle().waTemplates.find((t) => t.trigger === trigger);
  return seed!;
}

/**
 * Reset in-memory cache (used in unit tests).
 */
export function resetContentCacheForTest(): void {
  cacheState = null;
  memoryOverlay = null;
}
