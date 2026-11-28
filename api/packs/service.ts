import crypto from 'crypto';
import type {ChartInput, ChartResult} from '../../src/types/chart.ts';
import type {SituationKey} from '../../src/types/divtara.ts';
import type {
  ClarityPackRecord,
  PackPlanContent,
  PackStatus,
} from '../../src/types/pack.ts';
import {getCachedUserChart, saveUserChartCache} from '../chart/cache.ts';
import {toIsoDate} from '../chart/constants.ts';
import {buildChartInputHash, computeChart, validateChartInput} from '../chart/engine.ts';
import {
  drawSeededTarotCards,
  getContentBundle,
  getContextLabelsAndChips,
  getPlaybookForSituationStage,
  getSituationRow,
} from '../content/store.ts';
import {getAdminDb} from '../firebaseAdmin.ts';
import {getUserEntitlement} from '../orders/service.ts';
import {enqueueWaMessage} from '../whatsapp/service.ts';
import {
  generateValidatedAstroNotes,
  type AstroNotesCaller,
} from './astroNotes.ts';
import {
  buildFallbackPackPlan,
  createSafetyRewriter,
  normalizePlanContent,
  writeClarityPackPlan,
  type PlanWriterHook,
} from './planWriter.ts';
import {
  enforcePackSafety,
  scanPackSafety,
  type PackSafetyRewriter,
} from './safety.ts';

const packsMemoryStore = new Map<string, ClarityPackRecord>();

export class EntitlementRequiredError extends Error {
  statusCode = 403;
  constructor(message = 'Clarity Pack entitlement is required before generating a plan.') {
    super(message);
    this.name = 'EntitlementRequiredError';
  }
}

export interface GeneratePackInput {
  uid: string;
  userName?: string;
  userPhone?: string;
  chartInput: ChartInput;
  situation: SituationKey;
  contextAnswers: number[];
  note?: string;
}

export interface GeneratePackTestHooks {
  packIdOverride?: string;
  astroNotesCaller?: AstroNotesCaller;
  planWriter?: PlanWriterHook;
  safetyRewriter?: PackSafetyRewriter;
}

export function addDaysIsoDate(isoTimestamp: string, days: number): string {
  const dt = new Date(isoTimestamp);
  const utc = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate() + days);
  return new Date(utc).toISOString().slice(0, 10);
}

async function persistPack(
  pack: ClarityPackRecord
): Promise<{persistedToFirestore: boolean}> {
  packsMemoryStore.set(pack.id, pack);
  try {
    const db = getAdminDb();
    await db.collection('packs').doc(pack.id).set(pack, {merge: false});
    return {persistedToFirestore: true};
  } catch {
    return {persistedToFirestore: false};
  }
}

/**
 * Strips internal astro notes, safety flags, and generation warnings before
 * sending a pack record to a standard end user (never expose raw jargon/notes).
 */
export function sanitizePackForUser(pack: ClarityPackRecord): ClarityPackRecord {
  return {
    ...pack,
    astroNotes: [],
    safetyFlags: [],
    generationWarnings: [],
    guideNotes: '',
    reviewFeedback: null,
  };
}

/**
 * Full Step 7C Clarity Pack server pipeline:
 * 1) Require entitlement & load cached chartFacts (computing if uncached)
 * 2) Gemini astro notes (JSON only, citing factIds)
 * 3) Validator drops unknown factIds / banned terms, retry once
 * 4) Pick playbook from content store by situation + stage
 * 5) Draw one deterministic seeded tarot card (seed = uid + packId)
 * 6) Plan writer: Claude (claude-sonnet-4-5) if ANTHROPIC_API_KEY else Gemini
 * 7) Safety module: block medical/legal/financial certainty, death, fear, guarantees, jargon; rewrite once or flag
 * 8) Save packs/{id} with status "in_review"
 */
export async function generateClarityPack(
  input: GeneratePackInput,
  hooks?: GeneratePackTestHooks
): Promise<{pack: ClarityPackRecord; persistedToFirestore: boolean}> {
  const entitlement = await getUserEntitlement(input.uid);
  if (!entitlement || !entitlement.clarityPack) {
    throw new EntitlementRequiredError();
  }

  const warnings: string[] = [];

  // 1) Load cached chartFacts (compute + cache if not yet cached)
  const validChartInput = validateChartInput(input.chartInput);
  const asOfDay = validChartInput.asOfDate
    ? toIsoDate(new Date(validChartInput.asOfDate))
    : toIsoDate(new Date());
  const chartInputHash = buildChartInputHash(validChartInput, asOfDay);

  let chart: ChartResult;
  const cachedChart = await getCachedUserChart(input.uid, chartInputHash);
  if (cachedChart) {
    chart = cachedChart.chart;
  } else {
    chart = computeChart(validChartInput);
    await saveUserChartCache(input.uid, chart);
  }

  // Load content store & situation/context metadata
  const {bundle} = await getContentBundle(false);
  const situationRow = getSituationRow(bundle, input.situation);
  const ctxMeta = getContextLabelsAndChips(bundle, input.situation, input.contextAnswers);
  const userNote = (input.note ?? '').trim().slice(0, 120);

  // 2 & 3) Gemini astro notes -> strict factIds & banned-term validator -> retry once
  const astroResult = await generateValidatedAstroNotes(
    {
      situation: input.situation,
      situationLabel: situationRow.label,
      contextPairs: ctxMeta.pairs,
      note: userNote,
      chartFacts: chart.chartFacts,
    },
    hooks?.astroNotesCaller
  );
  if (astroResult.warning) warnings.push(astroResult.warning);

  // 4) Pick playbook from content store by situation & stage
  const playbook = getPlaybookForSituationStage(bundle, input.situation, ctxMeta.userStatus);

  // 5) One seeded tarot card (seed = uid + packId, deterministic)
  const packId =
    hooks?.packIdOverride ??
    `pack_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const tarotSeed = `${input.uid}:${packId}`;
  const drawnCards = drawSeededTarotCards(bundle, tarotSeed, 1);
  const tarotRow = drawnCards[0];

  // 6) Plan writer (Claude if ANTHROPIC_API_KEY else Gemini else calm playbook fallback)
  const planWriterInput = {
    situation: input.situation,
    situationLabel: situationRow.label,
    userStatus: ctxMeta.userStatus,
    contextPairs: ctxMeta.pairs,
    userNote,
    astroNotes: astroResult.notes,
    playbook,
    tarotCard: tarotRow,
  };
  const fallbackPlan = buildFallbackPackPlan(planWriterInput);
  const written = hooks?.planWriter
    ? await hooks.planWriter(planWriterInput)
    : await writeClarityPackPlan(planWriterInput);
  if (written.warning) warnings.push(written.warning);

  // 7) Safety module (block medical/legal/financial certainty, death, fear, guarantees, jargon; rewrite once or flag)
  const rewriter = hooks?.safetyRewriter ?? createSafetyRewriter(fallbackPlan);
  const safeResult = await enforcePackSafety(written.plan, astroResult.notes, rewriter);

  // 8) Save packs/{id} with status "in_review"
  const nowIso = new Date().toISOString();
  const pack: ClarityPackRecord = {
    id: packId,
    uid: input.uid,
    ...(input.userName ? {userName: input.userName.trim().slice(0, 80)} : {}),
    ...(input.userPhone ? {userPhone: input.userPhone.trim().slice(0, 24)} : {}),
    orderId: entitlement.activeOrderId,
    product: entitlement.product,
    situation: input.situation,
    situationLabel: situationRow.label,
    userStatus: ctxMeta.userStatus,
    contextChips: ctxMeta.chips,
    userNote,
    status: 'in_review',
    astroNotes: astroResult.notes,
    droppedNotesCount: astroResult.droppedCount,
    astroRetried: astroResult.retried,
    playbookId: playbook.id,
    playbookCoachType: playbook.coach_type,
    tarotCard: {
      id: tarotRow.id,
      card: tarotRow.card,
      reflection: tarotRow.reflection,
      seed: tarotSeed,
    },
    plan: safeResult.plan,
    stepCompletions: [false, false, false, false, false],
    writerProvider: written.writerProvider,
    safetyRewritten: safeResult.safetyRewritten,
    safetyFlags: safeResult.safetyFlags,
    generationWarnings: warnings,
    guideNotes: '',
    reviewFeedback: null,
    releasedBy: null,
    releasedAt: null,
    checkInDate: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const {persistedToFirestore} = await persistPack(pack);
  return {pack, persistedToFirestore};
}

export async function getPackById(packId: string): Promise<ClarityPackRecord | null> {
  try {
    const db = getAdminDb();
    const snap = await db.collection('packs').doc(packId).get();
    if (snap.exists) {
      const data = snap.data() as ClarityPackRecord;
      packsMemoryStore.set(packId, data);
      return data;
    }
  } catch {
    // Graceful fallback to memory mirror
  }
  return packsMemoryStore.get(packId) ?? null;
}

export async function getLatestUserPack(uid: string): Promise<ClarityPackRecord | null> {
  const candidates = new Map<string, ClarityPackRecord>();

  for (const pack of packsMemoryStore.values()) {
    if (pack.uid === uid) {
      candidates.set(pack.id, pack);
    }
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('packs').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as ClarityPackRecord;
      candidates.set(data.id || docSnap.id, data);
      packsMemoryStore.set(data.id || docSnap.id, data);
    }
  } catch {
    // Graceful fallback to memory mirror
  }

  const sorted = Array.from(candidates.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  return sorted[0] ?? null;
}

export async function listPacksForReview(
  statusFilter: PackStatus | 'all' = 'in_review'
): Promise<ClarityPackRecord[]> {
  const merged = new Map<string, ClarityPackRecord>();

  for (const pack of packsMemoryStore.values()) {
    merged.set(pack.id, pack);
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('packs').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as ClarityPackRecord;
      merged.set(data.id || docSnap.id, data);
      packsMemoryStore.set(data.id || docSnap.id, data);
    }
  } catch {
    // Graceful fallback to memory mirror
  }

  return Array.from(merged.values())
    .filter((p) => (statusFilter === 'all' ? true : p.status === statusFilter))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function togglePackStepCompletion(
  uid: string,
  packId: string,
  stepIndex: number,
  done: boolean
): Promise<{pack: ClarityPackRecord; persistedToFirestore: boolean}> {
  if (!Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex > 4) {
    throw new Error('stepIndex must be an integer between 0 and 4.');
  }
  const existing = await getPackById(packId);
  if (!existing) {
    throw new Error('Clarity Pack not found.');
  }
  if (existing.uid !== uid) {
    throw new Error('Forbidden: cannot update another user’s Clarity Pack.');
  }
  if (existing.status !== 'released') {
    throw new Error('Steps can only be ticked after your guide has released the plan.');
  }

  const nextCompletions = [...existing.stepCompletions] as [
    boolean,
    boolean,
    boolean,
    boolean,
    boolean,
  ];
  nextCompletions[stepIndex] = Boolean(done);

  const nextSteps = existing.plan.sevenDayPlan.map((step, idx) =>
    idx === stepIndex ? {...step, done: Boolean(done)} : step
  ) as PackPlanContent['sevenDayPlan'];

  const updated: ClarityPackRecord = {
    ...existing,
    stepCompletions: nextCompletions,
    plan: {
      ...existing.plan,
      sevenDayPlan: nextSteps,
    },
    updatedAt: new Date().toISOString(),
  };

  packsMemoryStore.set(packId, updated);

  try {
    const db = getAdminDb();
    await db
      .collection('packs')
      .doc(packId)
      .set(
        {
          stepCompletions: updated.stepCompletions,
          plan: updated.plan,
          updatedAt: updated.updatedAt,
        },
        {merge: true}
      );
    return {pack: updated, persistedToFirestore: true};
  } catch {
    return {pack: updated, persistedToFirestore: false};
  }
}

export async function editPackInReview(
  packId: string,
  edits: {
    plan?: Partial<PackPlanContent>;
    guideNotes?: string;
  }
): Promise<{pack: ClarityPackRecord; persistedToFirestore: boolean}> {
  const existing = await getPackById(packId);
  if (!existing) {
    throw new Error('Clarity Pack not found.');
  }

  const mergedPlan = edits.plan
    ? normalizePlanContent({...existing.plan, ...edits.plan}, existing.plan)
    : existing.plan;

  // Preserve step completion booleans
  const planWithDone: PackPlanContent = {
    ...mergedPlan,
    sevenDayPlan: mergedPlan.sevenDayPlan.map((step, idx) => ({
      ...step,
      done: existing.stepCompletions[idx] ?? false,
    })) as PackPlanContent['sevenDayPlan'],
  };

  const safetyFlags = scanPackSafety(planWithDone, existing.astroNotes);
  const guideNotes =
    typeof edits.guideNotes === 'string'
      ? edits.guideNotes.trim().slice(0, 600)
      : existing.guideNotes;

  const updated: ClarityPackRecord = {
    ...existing,
    plan: planWithDone,
    safetyFlags,
    guideNotes,
    updatedAt: new Date().toISOString(),
  };

  const {persistedToFirestore} = await persistPack(updated);
  return {pack: updated, persistedToFirestore};
}

export async function approvePack(
  packId: string,
  reviewerUid: string,
  edits?: {plan?: Partial<PackPlanContent>; guideNotes?: string}
): Promise<{pack: ClarityPackRecord; persistedToFirestore: boolean}> {
  let base = await getPackById(packId);
  if (!base) {
    throw new Error('Clarity Pack not found.');
  }

  if (edits && (edits.plan || typeof edits.guideNotes === 'string')) {
    const edited = await editPackInReview(packId, edits);
    base = edited.pack;
  }

  const nowIso = new Date().toISOString();
  const checkInDate = addDaysIsoDate(nowIso, 7);

  const released: ClarityPackRecord = {
    ...base,
    status: 'released',
    reviewFeedback: null,
    releasedBy: reviewerUid,
    releasedAt: nowIso,
    checkInDate,
    updatedAt: nowIso,
  };

  const {persistedToFirestore} = await persistPack(released);

  // Auto-enqueue WhatsApp ops message when plan is released
  await enqueueWaMessage({
    dedupeKey: `plan_released:${released.id}`,
    trigger: 'plan_released',
    uid: released.uid,
    refId: released.id,
    recipientName: released.userName,
    recipientPhone: released.userPhone,
  });

  return {pack: released, persistedToFirestore};
}

export async function sendBackPack(
  packId: string,
  reviewerUid: string,
  feedback: string
): Promise<{pack: ClarityPackRecord; persistedToFirestore: boolean}> {
  const existing = await getPackById(packId);
  if (!existing) {
    throw new Error('Clarity Pack not found.');
  }

  const cleanFeedback = feedback.trim().slice(0, 400);
  const nowIso = new Date().toISOString();
  const updated: ClarityPackRecord = {
    ...existing,
    status: 'changes_requested',
    reviewFeedback: cleanFeedback || 'Needs revision before release.',
    guideNotes: existing.guideNotes
      ? existing.guideNotes
      : `Sent back by ${reviewerUid}: ${cleanFeedback || 'Needs revision.'}`,
    updatedAt: nowIso,
  };

  const {persistedToFirestore} = await persistPack(updated);
  return {pack: updated, persistedToFirestore};
}

export async function deleteUserPacks(uid: string): Promise<void> {
  for (const [id, pack] of packsMemoryStore.entries()) {
    if (pack.uid === uid) {
      packsMemoryStore.delete(id);
    }
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('packs').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      await docSnap.ref.delete();
    }
  } catch {
    // Best-effort cleanup
  }
}

export function resetPacksMemoryForTest(): void {
  packsMemoryStore.clear();
}
