import crypto from 'crypto';
import {GoogleGenAI, Type} from '@google/genai';
import type {ChartFact, ChartInput, ChartResult} from '../../src/types/chart.ts';
import type {
  AskAnswerParts,
  AskRecord,
  AskStateResponse,
  AskTopic,
  SubmitAskResponse,
} from '../../src/types/dailyAsk.ts';
import type {SituationKey} from '../../src/types/divtara.ts';
import type {ClarityPackRecord} from '../../src/types/pack.ts';
import {
  getAnyCachedUserChart,
  getCachedUserChart,
  saveUserChartCache,
} from '../chart/cache.ts';
import {buildChartInputHash, computeChart, validateChartInput} from '../chart/engine.ts';
import {
  getAskChipsForSituation,
  getContentBundle,
  getContextLabelsAndChips,
  getPlaybookForSituationStage,
  getSituationRow,
} from '../content/store.ts';
import {getIstDateString} from '../daily/ist.ts';
import {getAdminDb} from '../firebaseAdmin.ts';
import {scanTextSafety} from '../packs/safety.ts';
import {getLatestUserPack} from '../packs/service.ts';
import {findForbiddenTerm, findUngroundedClaim} from '../summary/validator.ts';
import {classifyAskQuestion, normalizeQuestion} from './classifier.ts';

export const GEMINI_ASK_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_ASK_TEMPERATURE = 0.4;
export const MAX_ASK_QUESTION_LENGTH = 280;
export const QUOTA_EXCEEDED_MESSAGE = 'Your free question resets tomorrow';

const asksMemory = new Map<string, AskRecord>();

export interface RawAskAnswerPayload {
  whatIsHappening?: unknown;
  oneThingToDo?: unknown;
  whatToWatch?: unknown;
  factIds?: unknown;
}

export type AskGeminiCaller = (
  userPrompt: string
) => Promise<{payload: RawAskAnswerPayload; model: string}>;

export interface SubmitAskInput {
  uid: string;
  question: string;
  situation: SituationKey;
  contextAnswers?: number[];
  chartInput?: ChartInput;
  note?: string;
  now?: Date;
}

export interface SubmitAskHooks {
  geminiCaller?: AskGeminiCaller;
}

const ASK_SYSTEM_PROMPT = `You answer one personal guidance question for a Divtara member.

STRICT RULES:
1. Ground any timing or chart insight ONLY in the provided "chartFacts" and the member's real-life context / Clarity Pack plan. Never invent signs, houses, planets, or dates.
2. Output ONLY valid JSON with three short, plain-language parts plus cited factIds:
   {
     "whatIsHappening": "1-2 short calm sentences explaining the core pattern",
     "oneThingToDo": "1-2 short sentences with one concrete, practical next step",
     "whatToWatch": "1-2 short sentences on one subtle trap or timing cue to keep in mind",
     "factIds": ["EXACT_FACT_ID"]
   }
3. Put real life first. Keep tone warm, practical, dignified, and probability-based ("leans toward", "supports", "asks for patience").
4. Cite 1 to 3 exact fact IDs from "chartFacts" when "chartFacts" is provided.
5. NEVER name any astrology system or raw jargon: no Vedic, Jyotish, Sidereal, Lahiri, Tropical, Western, Vimshottari, Parashari, Jaimini, KP, Ayanamsa, Whole-sign, Nakshatra, Dasha, Mahadasha, Antardasha, Pratyantardasha, Sade Sati, Tara Bala, Chandrashtama, Kundli, Dosha, Manglik, Tarot.
6. NEVER use fear words, guarantees ("will", "guaranteed", "destined"), or medical/legal/financial predictions.`;

function summarizeChartFactsForAsk(
  chart: ChartResult | null
): Record<string, string | number | boolean | null> {
  if (!chart) return {};
  const subset: Record<string, string | number | boolean | null> = {};
  const prefixes = [
    'ASC_SIGN',
    'MOON_SIGN',
    'PL_SUN_',
    'PL_SATURN_',
    'PL_JUPITER_',
    'PL_RAHU_',
    'DASHA_CURRENT',
    'TRANSIT_JUPITER_CURRENT',
    'TRANSIT_SATURN_CURRENT',
    'TRANSIT_RAHU_CURRENT',
    'DAILY_MOON_SIGN',
    'DAILY_TARA_QUALITY',
    'SADE_SATI_ACTIVE',
    'LIFE_PATH_NUMBER',
  ];
  for (const [id, fact] of Object.entries(chart.chartFacts)) {
    if (prefixes.some((p) => id === p || id.startsWith(p))) {
      subset[id] = fact.value;
    }
  }
  return subset;
}

export function validateAskAnswerPayload(
  raw: RawAskAnswerPayload,
  chartFacts: Record<string, ChartFact>
): {
  valid: boolean;
  reason: string | null;
  answer?: AskAnswerParts;
  factIds?: string[];
} {
  const whatIsHappening =
    typeof raw.whatIsHappening === 'string'
      ? raw.whatIsHappening.trim().replace(/\s+/g, ' ')
      : '';
  const oneThingToDo =
    typeof raw.oneThingToDo === 'string'
      ? raw.oneThingToDo.trim().replace(/\s+/g, ' ')
      : '';
  const whatToWatch =
    typeof raw.whatToWatch === 'string'
      ? raw.whatToWatch.trim().replace(/\s+/g, ' ')
      : '';
  const factIdsRaw = Array.isArray(raw.factIds)
    ? raw.factIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];

  if (!whatIsHappening || whatIsHappening.length > 360) {
    return {valid: false, reason: 'whatIsHappening is missing or too long'};
  }
  if (!oneThingToDo || oneThingToDo.length > 360) {
    return {valid: false, reason: 'oneThingToDo is missing or too long'};
  }
  if (!whatToWatch || whatToWatch.length > 360) {
    return {valid: false, reason: 'whatToWatch is missing or too long'};
  }

  const validFactKeys = new Set(Object.keys(chartFacts));
  const hasChartFacts = validFactKeys.size > 0;
  const uniqueFactIds = Array.from(new Set(factIdsRaw));

  if (hasChartFacts) {
    if (uniqueFactIds.length === 0) {
      return {valid: false, reason: 'missing factIds'};
    }
    const unknownId = uniqueFactIds.find((id) => !validFactKeys.has(id));
    if (unknownId) {
      return {valid: false, reason: `unknown factId "${unknownId}"`};
    }
  }

  const fields = {whatIsHappening, oneThingToDo, whatToWatch};
  const safetyFlags = scanTextSafety(fields);
  if (safetyFlags.length > 0) {
    return {
      valid: false,
      reason: `safety violation [${safetyFlags[0].category}]: "${safetyFlags[0].matchedTerm}"`,
    };
  }

  for (const [field, text] of Object.entries(fields)) {
    const forbidden = findForbiddenTerm(text);
    if (forbidden) {
      return {valid: false, reason: `${field} ${forbidden}`};
    }
    if (hasChartFacts) {
      const ungrounded = findUngroundedClaim(text, chartFacts);
      if (ungrounded) {
        return {valid: false, reason: `${field} ${ungrounded}`};
      }
    }
  }

  return {
    valid: true,
    reason: null,
    answer: {whatIsHappening, oneThingToDo, whatToWatch},
    factIds: uniqueFactIds,
  };
}

export async function callGeminiAskApi(
  userPrompt: string
): Promise<{payload: RawAskAnswerPayload; model: string}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const model = process.env.GEMINI_ASK_MODEL?.trim() || GEMINI_ASK_MODEL;
  const supportsTemperature = !/^gemini-4-(hydrogen|neon|argon|carbon)$/.test(model);

  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction: ASK_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      ...(supportsTemperature ? {temperature: GEMINI_ASK_TEMPERATURE} : {}),
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          whatIsHappening: {
            type: Type.STRING,
            description: '1-2 calm sentences explaining what is happening.',
          },
          oneThingToDo: {
            type: Type.STRING,
            description: '1-2 short sentences giving one practical next step.',
          },
          whatToWatch: {
            type: Type.STRING,
            description: '1-2 short sentences on one thing to watch or keep in mind.',
          },
          factIds: {
            type: Type.ARRAY,
            items: {type: Type.STRING},
            description: '1-3 exact fact IDs from chartFacts.',
          },
        },
        required: ['whatIsHappening', 'oneThingToDo', 'whatToWatch', 'factIds'],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty Ask response.');
  }

  const parsed = JSON.parse(rawText) as RawAskAnswerPayload;
  return {payload: parsed, model};
}

async function persistAskRecord(record: AskRecord): Promise<boolean> {
  asksMemory.set(record.id, record);
  try {
    const db = getAdminDb();
    await db.collection('asks').doc(record.id).set(record, {merge: false});
    return true;
  } catch {
    return false;
  }
}

async function loadUserAsks(uid: string): Promise<AskRecord[]> {
  const merged = new Map<string, AskRecord>();
  for (const item of asksMemory.values()) {
    if (item.uid === uid) {
      merged.set(item.id, item);
    }
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('asks').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as AskRecord;
      const id = data.id || docSnap.id;
      merged.set(id, data);
      asksMemory.set(id, data);
    }
  } catch {
    // Graceful memory fallback
  }

  return Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function resolveChartForAsk(
  uid: string,
  dateIst: string,
  chartInput?: ChartInput
): Promise<ChartResult | null> {
  if (chartInput) {
    try {
      const validInput = validateChartInput({...chartInput, asOfDate: dateIst});
      const inputHash = buildChartInputHash(validInput, dateIst);
      const cached = await getCachedUserChart(uid, inputHash);
      if (cached) return cached.chart;
      const computed = computeChart(validInput);
      await saveUserChartCache(uid, computed);
      return computed;
    } catch {
      // Fall back to cached chart
    }
  }
  return getAnyCachedUserChart(uid);
}

function buildFallbackAskAnswer(params: {
  topic: AskTopic;
  playbookStep: string;
  playbookPractice: string;
  releasedPack: ClarityPackRecord | null;
  chartFacts: Record<string, ChartFact>;
}): {answer: AskAnswerParts; factIds: string[]} {
  const {playbookStep, playbookPractice, releasedPack, chartFacts} = params;
  const planStep = releasedPack?.plan.sevenDayPlan.find((s) => !s.done)?.text;
  const planAvoid = releasedPack?.plan.whatToAvoid[0];

  const factIds: string[] = [];
  if (chartFacts.MOON_SIGN) factIds.push('MOON_SIGN');
  if (chartFacts.ASC_SIGN) factIds.push('ASC_SIGN');

  return {
    answer: {
      whatIsHappening:
        releasedPack?.plan.headline ||
        `This season leans toward steady preparation rather than rushing a final verdict. Your current focus benefits from ${playbookPractice.toLowerCase()}.`,
      oneThingToDo:
        planStep ||
        `${playbookStep} Keep it small enough to finish calmly this week.`,
      whatToWatch:
        planAvoid ||
        'Watch the urge to force certainty in one sitting — gather one real-world proof point before locking in.',
    },
    factIds,
  };
}

export async function getAskState(
  uid: string,
  situation: SituationKey,
  now: Date = new Date()
): Promise<AskStateResponse> {
  const todayIst = getIstDateString(now);
  const [{bundle}, history] = await Promise.all([
    getContentBundle(false),
    loadUserAsks(uid),
  ]);

  const sitRow = getSituationRow(bundle, situation);
  const suggestions = getAskChipsForSituation(bundle, situation);
  const freeUsedToday = history.some(
    (item) => item.dateIst === todayIst && item.countedAgainstQuota
  );

  return {
    todayIst,
    freeUsedToday,
    remainingToday: freeUsedToday ? 0 : 1,
    history: history.slice(0, 30),
    suggestions,
    situationLabel: sitRow.label,
  };
}

export async function submitAskQuestion(
  input: SubmitAskInput,
  hooks?: SubmitAskHooks
): Promise<SubmitAskResponse> {
  const cleanedQuestion = input.question.trim().replace(/\s+/g, ' ');
  if (!cleanedQuestion) {
    throw new Error('Please write a question first.');
  }
  if (cleanedQuestion.length > MAX_ASK_QUESTION_LENGTH) {
    throw new Error(`Questions can be up to ${MAX_ASK_QUESTION_LENGTH} characters.`);
  }

  const now = input.now ?? new Date();
  const todayIst = getIstDateString(now);
  const normalizedQuestion = normalizeQuestion(cleanedQuestion);
  const existingHistory = await loadUserAsks(input.uid);

  // 1) Cache hit on same IST day for same normalized question — no extra quota or model call
  const cachedHit = existingHistory.find(
    (item) =>
      item.dateIst === todayIst &&
      item.normalizedQuestion === normalizedQuestion &&
      !item.offTopic &&
      item.answer !== null
  );
  if (cachedHit) {
    const state = await getAskState(input.uid, input.situation, now);
    return {
      quotaExceeded: false,
      cached: true,
      ask: {...cachedHit, source: 'cache'},
      state,
    };
  }

  // 2) Topic & off-topic classifier BEFORE consuming quota
  const classification = classifyAskQuestion(cleanedQuestion);
  if (classification.offTopic) {
    const redirectRecord: AskRecord = {
      id: `ask_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      uid: input.uid,
      dateIst: todayIst,
      question: cleanedQuestion,
      normalizedQuestion,
      topic: 'off_topic',
      offTopic: true,
      offTopicReason: classification.offTopicReason,
      countedAgainstQuota: false,
      redirectMessage: classification.redirectMessage,
      answer: null,
      factIds: [],
      source: 'redirect',
      createdAt: now.toISOString(),
    };
    await persistAskRecord(redirectRecord);
    const state = await getAskState(input.uid, input.situation, now);
    return {
      quotaExceeded: false,
      cached: false,
      ask: redirectRecord,
      state,
    };
  }

  // 3) Free daily quota check (1 counted question per IST day)
  const alreadyUsedToday = existingHistory.some(
    (item) => item.dateIst === todayIst && item.countedAgainstQuota
  );
  if (alreadyUsedToday) {
    const state = await getAskState(input.uid, input.situation, now);
    return {
      quotaExceeded: true,
      message: QUOTA_EXCEEDED_MESSAGE,
      upsell: 'guide_call',
      cached: false,
      ask: null,
      state,
    };
  }

  // 4) Gather chartFacts + situation + released Clarity Pack (if any)
  const [{bundle}, chart, latestPack] = await Promise.all([
    getContentBundle(false),
    resolveChartForAsk(input.uid, todayIst, input.chartInput),
    getLatestUserPack(input.uid),
  ]);

  const releasedPack = latestPack && latestPack.status === 'released' ? latestPack : null;
  const situationRow = getSituationRow(bundle, input.situation);
  const ctxMeta = getContextLabelsAndChips(bundle, input.situation, input.contextAnswers ?? [0, 0, 0]);
  const playbook = getPlaybookForSituationStage(bundle, input.situation, ctxMeta.userStatus);
  const chartFacts = chart?.chartFacts ?? {};

  const fallback = buildFallbackAskAnswer({
    topic: classification.topic as AskTopic,
    playbookStep: playbook.step_1,
    playbookPractice: playbook.practice,
    releasedPack,
    chartFacts,
  });

  let chosenAnswer = fallback.answer;
  let chosenFactIds = fallback.factIds;
  let source: 'gemini' | 'fallback' = 'fallback';

  const caller = hooks?.geminiCaller ?? (process.env.GEMINI_API_KEY?.trim() ? callGeminiAskApi : null);
  if (caller) {
    const promptContext = {
      dateIst: todayIst,
      question: cleanedQuestion,
      topic: classification.topic,
      situation: situationRow.label,
      contextChips: ctxMeta.chips,
      userNote: (input.note ?? '').trim().slice(0, 120),
      releasedPlanSummary: releasedPack
        ? {
            headline: releasedPack.plan.headline,
            nextSteps: releasedPack.plan.sevenDayPlan.map((s) => s.text),
            whatToAvoid: releasedPack.plan.whatToAvoid,
          }
        : null,
      chartFacts: summarizeChartFactsForAsk(chart),
    };

    const basePrompt = [
      'Answer this member question using ONLY the context and chartFacts below:',
      JSON.stringify(promptContext, null, 2),
      'Return ONLY valid JSON with whatIsHappening, oneThingToDo, whatToWatch, and factIds.',
    ].join('\n\n');

    for (let attempt = 0; attempt < 2; attempt++) {
      const prompt =
        attempt === 0
          ? basePrompt
          : `${basePrompt}\n\nIMPORTANT RETRY: Your previous draft failed validation. Cite ONLY exact factIds from chartFacts, use plain English with zero astrology jargon, and avoid guarantees or fear words.`;
      try {
        const res = await caller(prompt);
        const validation = validateAskAnswerPayload(res.payload, chartFacts);
        if (validation.valid && validation.answer) {
          chosenAnswer = validation.answer;
          chosenFactIds = validation.factIds ?? [];
          source = 'gemini';
          break;
        }
      } catch {
        break;
      }
    }
  }

  const record: AskRecord = {
    id: `ask_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
    uid: input.uid,
    dateIst: todayIst,
    question: cleanedQuestion,
    normalizedQuestion,
    topic: classification.topic,
    offTopic: false,
    offTopicReason: null,
    countedAgainstQuota: true,
    redirectMessage: null,
    answer: chosenAnswer,
    factIds: chosenFactIds,
    source,
    createdAt: now.toISOString(),
  };

  await persistAskRecord(record);
  const state = await getAskState(input.uid, input.situation, now);

  return {
    quotaExceeded: false,
    cached: false,
    ask: record,
    state,
  };
}

export async function listAllAsks(): Promise<AskRecord[]> {
  const merged = new Map<string, AskRecord>();
  for (const item of asksMemory.values()) {
    merged.set(item.id, item);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('asks').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as AskRecord;
      const id = data.id || docSnap.id;
      const rec = {...data, id};
      merged.set(id, rec);
      asksMemory.set(id, rec);
    }
  } catch {
    // Graceful memory fallback
  }
  return Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listUserAsks(uid: string): Promise<AskRecord[]> {
  return loadUserAsks(uid);
}

export async function deleteUserAsks(uid: string): Promise<void> {
  for (const [id, rec] of asksMemory.entries()) {
    if (rec.uid === uid) asksMemory.delete(id);
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('asks').where('uid', '==', uid).get();
    for (const d of snap.docs) await d.ref.delete();
  } catch {
    // Best-effort cleanup
  }
}

export function resetAsksMemoryForTest(): void {
  asksMemory.clear();
}
