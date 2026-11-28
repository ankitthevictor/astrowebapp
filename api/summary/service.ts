import crypto from 'crypto';
import {GoogleGenAI, Type} from '@google/genai';
import type {ChartInput, ChartResult} from '../../src/types/chart.ts';
import type {
  FeedbackRecord,
  FeedbackSubmission,
  FreeSummaryRecord,
  SummaryWhyFact,
} from '../../src/types/content.ts';
import type {SituationKey} from '../../src/types/divtara.ts';
import {getCachedUserChart, saveUserChartCache} from '../chart/cache.ts';
import {toIsoDate} from '../chart/constants.ts';
import {buildChartInputHash, computeChart, validateChartInput} from '../chart/engine.ts';
import {
  getContentBundle,
  getContextLabelsAndChips,
  getFitLineForSituationStatus,
  getSituationRow,
} from '../content/store.ts';
import {getAdminDb} from '../firebaseAdmin.ts';
import {buildPatternUserPrompt, GEMINI_PATTERN_SYSTEM_PROMPT} from './prompt.ts';
import {validatePatternOutput, type RawGeminiPatternPayload} from './validator.ts';

export const GEMINI_SUMMARY_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_SUMMARY_TEMPERATURE = 0.3;

const summaryMemoryCache = new Map<string, FreeSummaryRecord>();
const feedbackMemoryStore: FeedbackRecord[] = [];

export interface GenerateSummaryInput {
  uid: string;
  chartInput: ChartInput;
  situation: SituationKey;
  contextAnswers: number[];
  note?: string;
  forceRegenerate?: boolean;
}

export type GeminiPatternCaller = (
  userPrompt: string
) => Promise<{payload: RawGeminiPatternPayload; model: string}>;

export function buildSummaryChips(chart: ChartResult): [string, string, string] {
  const risingChip =
    chart.input.timeConfidence === 'unknown'
      ? 'Rising · time needed'
      : chart.input.timeConfidence === 'approximate'
        ? `${chart.ascendant.sign} rising (approx.)`
        : `${chart.ascendant.sign} rising`;
  const moonChip = `${chart.planets.Moon.sign} Moon`;
  const lifeChip = `Life number ${chart.lifePath.number}`;
  return [risingChip, moonChip, lifeChip];
}

function buildSummaryInputHash(params: {
  chartInputHash: string;
  situation: SituationKey;
  contextAnswers: number[];
  note: string;
}): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        c: params.chartInputHash,
        s: params.situation,
        a: params.contextAnswers,
        n: params.note.trim().slice(0, 90),
      })
    )
    .digest('hex')
    .slice(0, 24);
}

/**
 * Default server-side Gemini caller using @google/genai SDK with temperature 0.3 and JSON schema.
 */
export async function callGeminiPatternApi(
  userPrompt: string
): Promise<{payload: RawGeminiPatternPayload; model: string}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in Secrets yet. Add GEMINI_API_KEY in Settings > Secrets to generate personalized Gemini pattern summaries.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const model = process.env.GEMINI_SUMMARY_MODEL?.trim() || GEMINI_SUMMARY_MODEL;
  const supportsTemperature = !/^gemini-4-(hydrogen|neon|argon|carbon)$/.test(model);

  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction: GEMINI_PATTERN_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      ...(supportsTemperature ? {temperature: GEMINI_SUMMARY_TEMPERATURE} : {}),
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: {
            type: Type.STRING,
            description: 'Max 14 words, warm, calm, practical, no fear, no astrology system names.',
          },
          whyFacts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: {
                  type: Type.STRING,
                  description: 'Plain-language sentence grounded only in the cited chartFacts.',
                },
                factIds: {
                  type: Type.ARRAY,
                  items: {type: Type.STRING},
                  description: 'Exact fact IDs from chartFacts supporting this sentence.',
                },
              },
              required: ['text', 'factIds'],
            },
          },
          chips: {
            type: Type.ARRAY,
            items: {type: Type.STRING},
            description: 'Exactly 3 chips: [rising, moon, life number].',
          },
        },
        required: ['headline', 'whyFacts', 'chips'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as RawGeminiPatternPayload;
  return {payload: parsed, model};
}

export async function getSavedUserSummary(uid: string): Promise<FreeSummaryRecord | null> {
  try {
    const db = getAdminDb();
    const snap = await db.collection('summaries').doc(uid).get();
    if (snap.exists) {
      const data = snap.data() as FreeSummaryRecord;
      summaryMemoryCache.set(uid, data);
      return data;
    }
  } catch {
    // Graceful fallback to memory cache in preview if Admin IAM is unavailable
  }

  return summaryMemoryCache.get(uid) ?? null;
}

async function persistUserSummary(
  summary: FreeSummaryRecord
): Promise<{persistedToFirestore: boolean}> {
  summaryMemoryCache.set(summary.uid, summary);
  try {
    const db = getAdminDb();
    await db.collection('summaries').doc(summary.uid).set(summary, {merge: false});
    return {persistedToFirestore: true};
  } catch {
    return {persistedToFirestore: false};
  }
}

export async function deleteUserSummaryCache(uid: string): Promise<void> {
  summaryMemoryCache.delete(uid);
  try {
    const db = getAdminDb();
    await db.collection('summaries').doc(uid).delete();
  } catch {
    // Best-effort cleanup
  }
}

/**
 * Full Step 6 pipeline:
 * 1. Compute (or fetch cached) deterministic chart via chart engine.
 * 2. Check summaries/{uid} cache for matching inputHash (same chart + situation + context = same answer).
 * 3. Call Gemini "pattern" call (temperature 0.3, JSON schema).
 * 4. Validate output: drop whyFacts with missing factIds; if headline fails validation,
 *    regenerate ONCE, then fall back to situations.headline_default.
 * 5. Save summaries/{uid} and return {chart, summary, cached, persistedToFirestore}.
 */
export async function generateFreeSummary(
  input: GenerateSummaryInput,
  customCaller?: GeminiPatternCaller
): Promise<{
  chart: ChartResult;
  summary: FreeSummaryRecord;
  cached: boolean;
  persistedToFirestore: boolean;
}> {
  const validChartInput = validateChartInput(input.chartInput);
  const asOfDay = validChartInput.asOfDate
    ? toIsoDate(new Date(validChartInput.asOfDate))
    : toIsoDate(new Date());
  const chartInputHash = buildChartInputHash(validChartInput, asOfDay);

  // Step 1: Chart engine (reuse cached charts/{uid} when hash matches)
  let chart: ChartResult;
  const cachedChart = await getCachedUserChart(input.uid, chartInputHash);
  if (cachedChart) {
    chart = cachedChart.chart;
  } else {
    chart = computeChart(validChartInput);
    await saveUserChartCache(input.uid, chart);
  }

  // Load content store (situations, context_questions, fit_lines)
  const {bundle} = await getContentBundle(false);
  const situationRow = getSituationRow(bundle, input.situation);
  const ctxMeta = getContextLabelsAndChips(bundle, input.situation, input.contextAnswers);
  const fitLine = getFitLineForSituationStatus(
    bundle,
    input.situation,
    ctxMeta.userStatus,
    ctxMeta.chips
  );
  const chips = buildSummaryChips(chart);
  const note = (input.note ?? '').trim().slice(0, 90);

  const summaryHash = buildSummaryInputHash({
    chartInputHash,
    situation: input.situation,
    contextAnswers: input.contextAnswers,
    note,
  });

  // Step 2: Cache check (same user + same chart + same context = same answer)
  if (!input.forceRegenerate && !customCaller) {
    const existing = await getSavedUserSummary(input.uid);
    if (existing && existing.inputHash === summaryHash && existing.source === 'gemini') {
      // Refresh fitLine in case content admin updated fit_lines
      const updatedExisting: FreeSummaryRecord = {
        ...existing,
        fitLine,
        chips,
      };
      return {
        chart,
        summary: updatedExisting,
        cached: true,
        persistedToFirestore: true,
      };
    }
  }

  // Step 3 & 4: Gemini pattern call -> Validator -> Regenerate once -> Fallback to situations.headline_default
  const caller = customCaller ?? callGeminiPatternApi;
  let headline = situationRow.headline_default;
  let whyFacts: SummaryWhyFact[] = [];
  let source: 'gemini' | 'fallback_default' = 'fallback_default';
  let regenerated = false;
  let droppedWhyFactsCount = 0;
  let modelUsed = GEMINI_SUMMARY_MODEL;
  let geminiWarning: string | null = null;

  try {
    const firstPrompt = buildPatternUserPrompt({
      situation: input.situation,
      situationLabel: situationRow.label,
      contextPairs: ctxMeta.pairs,
      note,
      chips,
      chartFacts: chart.chartFacts,
    });

    const firstResp = await caller(firstPrompt);
    modelUsed = firstResp.model;
    let validation = validatePatternOutput(firstResp.payload, chart.chartFacts);
    droppedWhyFactsCount += validation.droppedWhyFactsCount;

    if (!validation.headlineValid) {
      // Regenerate ONCE when headline mentions anything outside chartFacts or fails rules
      regenerated = true;
      const retryPrompt = buildPatternUserPrompt({
        situation: input.situation,
        situationLabel: situationRow.label,
        contextPairs: ctxMeta.pairs,
        note,
        chips,
        chartFacts: chart.chartFacts,
        retryReason: validation.headlineFailureReason ?? 'Headline failed fact validation.',
      });

      const retryResp = await caller(retryPrompt);
      modelUsed = retryResp.model;
      const retryValidation = validatePatternOutput(retryResp.payload, chart.chartFacts);
      droppedWhyFactsCount += retryValidation.droppedWhyFactsCount;
      validation = retryValidation;
    }

    if (validation.headlineValid) {
      headline = validation.sanitizedHeadline;
      source = 'gemini';
    } else {
      // Fall back to situations.headline_default after regeneration still fails
      headline = situationRow.headline_default;
      source = 'fallback_default';
    }

    whyFacts = validation.validWhyFacts;
  } catch (err) {
    geminiWarning =
      err instanceof Error
        ? err.message
        : 'Gemini summary service unavailable; showing default situation headline.';
    headline = situationRow.headline_default;
    whyFacts = [];
    source = 'fallback_default';
  }

  const nowIso = new Date().toISOString();
  const summary: FreeSummaryRecord = {
    uid: input.uid,
    inputHash: summaryHash,
    situation: input.situation,
    userStatus: ctxMeta.userStatus,
    contextChips: ctxMeta.chips,
    headline,
    whyFacts,
    chips,
    fitLine,
    source,
    regenerated,
    droppedWhyFactsCount,
    model: modelUsed,
    geminiWarning,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // Step 5: Save summaries/{uid}
  const {persistedToFirestore} = await persistUserSummary(summary);
  return {
    chart,
    summary,
    cached: false,
    persistedToFirestore,
  };
}

/**
 * Persist user fit feedback ("Yes, it fits" / "Not quite" + comment) into Firestore feedback/{id}.
 */
export async function saveFeedbackRecord(
  uid: string,
  raw: FeedbackSubmission
): Promise<{record: FeedbackRecord; persistedToFirestore: boolean}> {
  const id = `fb_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const record: FeedbackRecord = {
    id,
    uid,
    situation: raw.situation,
    userStatus: raw.userStatus.trim().slice(0, 60),
    fit: raw.fit === 'yes' ? 'yes' : 'no',
    comment: raw.comment.trim().slice(0, 300),
    fitLine: raw.fitLine.trim().slice(0, 320),
    summaryHeadline: raw.summaryHeadline.trim().slice(0, 180),
    createdAt: new Date().toISOString(),
  };

  feedbackMemoryStore.push(record);
  if (feedbackMemoryStore.length > 200) {
    feedbackMemoryStore.shift();
  }

  try {
    const db = getAdminDb();
    await db.collection('feedback').doc(id).set(record);
    return {record, persistedToFirestore: true};
  } catch {
    return {record, persistedToFirestore: false};
  }
}

export async function listAllSummaries(): Promise<FreeSummaryRecord[]> {
  const merged = new Map<string, FreeSummaryRecord>();
  for (const [uid, rec] of summaryMemoryCache.entries()) {
    merged.set(uid, rec);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('summaries').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as FreeSummaryRecord;
      const uid = data.uid || docSnap.id;
      const rec = {...data, uid};
      merged.set(uid, rec);
      summaryMemoryCache.set(uid, rec);
    }
  } catch {
    // Graceful fallback to memory store
  }
  return Array.from(merged.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listAllFeedback(): Promise<FeedbackRecord[]> {
  const merged = new Map<string, FeedbackRecord>();
  for (const item of feedbackMemoryStore) {
    merged.set(item.id, item);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('feedback').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as FeedbackRecord;
      const id = data.id || docSnap.id;
      merged.set(id, {...data, id});
    }
  } catch {
    // Graceful fallback to memory store
  }
  return Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteUserFeedback(uid: string): Promise<void> {
  for (let i = feedbackMemoryStore.length - 1; i >= 0; i--) {
    if (feedbackMemoryStore[i].uid === uid) {
      feedbackMemoryStore.splice(i, 1);
    }
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('feedback').where('uid', '==', uid).get();
    for (const d of snap.docs) await d.ref.delete();
  } catch {
    // Best-effort cleanup
  }
}

export function resetSummaryMemoryForTest(): void {
  summaryMemoryCache.clear();
  feedbackMemoryStore.length = 0;
}
