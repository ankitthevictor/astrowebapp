import {GoogleGenAI, Type} from '@google/genai';
import type {ChartFact, ChartInput, ChartResult} from '../../src/types/chart.ts';
import type {ContentBundle} from '../../src/types/content.ts';
import {
  MOOD_OPTIONS,
  type DailyNoteRecord,
  type DailyStatusResponse,
  type MoodLabel,
  type MoodRecord,
  type OpenDailyNoteResponse,
  type SaveMoodResponse,
} from '../../src/types/dailyAsk.ts';
import type {SituationKey} from '../../src/types/divtara.ts';
import {
  getAnyCachedUserChart,
  getCachedUserChart,
  saveUserChartCache,
} from '../chart/cache.ts';
import {buildChartInputHash, computeChart, validateChartInput} from '../chart/engine.ts';
import {
  getContentBundle,
  getContextLabelsAndChips,
  getSituationRow,
  pickDailyNoteForDate,
} from '../content/store.ts';
import {getAdminDb} from '../firebaseAdmin.ts';
import {scanTextSafety} from '../packs/safety.ts';
import {countWords, findForbiddenTerm, findUngroundedClaim} from '../summary/validator.ts';
import {
  buildIstWeekDots,
  computeConsecutiveStreak,
  formatIstDateLabel,
  getIstDateString,
} from './ist.ts';

export const GEMINI_DAILY_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_DAILY_TEMPERATURE = 0.4;
export const STREAK_REWARD_DAYS = 7;

const MOOD_SET = new Set<string>(MOOD_OPTIONS);

const dailyNotesMemory = new Map<string, DailyNoteRecord>();
const moodsMemory = new Map<string, MoodRecord>();
const timingRewardMemory = new Set<string>();

export interface RawDailyNotePayload {
  title?: unknown;
  body?: unknown;
  action?: unknown;
  reflectionQuestion?: unknown;
  factIds?: unknown;
}

export type DailyNoteGeminiCaller = (
  userPrompt: string
) => Promise<{payload: RawDailyNotePayload; model: string}>;

export interface OpenDailyNoteInput {
  uid: string;
  situation: SituationKey;
  contextAnswers?: number[];
  chartInput?: ChartInput;
  now?: Date;
}

export interface DailyNoteHooks {
  geminiCaller?: DailyNoteGeminiCaller;
}

const DAILY_NOTE_SYSTEM_PROMPT = `You write Divtara's calm daily morning note for one user on one specific day.

STRICT RULES:
1. Ground every astrological observation ONLY in the provided "chartFacts" and "todayTransits". Never invent or guess any sign, planet, or date.
2. Output ONLY valid JSON:
   {
     "title": "max 8 words, warm, grounded",
     "body": ["short line 1", "short line 2", "optional short line 3"],
     "action": "one small, concrete, low-pressure action for today",
     "reflectionQuestion": "one calm reflection question for today",
     "factIds": ["EXACT_FACT_ID"]
   }
3. Real life comes first: acknowledge the user's situation and recent moods gently without sounding clinical or dramatic.
4. Keep "title" at most 8 words. Keep "body" to 2 or 3 short lines (1 sentence per line).
5. Cite 1 to 3 exact fact IDs from "chartFacts" in "factIds".
6. NEVER name any astrology system or raw jargon: no Vedic, Jyotish, Sidereal, Lahiri, Tropical, Western, Vimshottari, Parashari, Jaimini, KP, Ayanamsa, Whole-sign, Nakshatra, Dasha, Mahadasha, Antardasha, Pratyantardasha, Sade Sati, Tara Bala, Chandrashtama, Kundli, Dosha, Manglik, Tarot.
7. NEVER use fear words, guarantees ("will", "guaranteed", "destined"), or medical/legal/financial predictions. Keep tone warm, calm, and practical.`;

const SITUATION_REFLECTIONS: Record<SituationKey, string[]> = {
  career: [
    'Which single task today would make the rest of the week feel lighter?',
    'What piece of work deserves your calmest hour before messages start?',
    'Who is one person whose honest perspective could sharpen your next move?',
  ],
  love: [
    'What small truth feels easier to say gently today than to hold inside?',
    'Where can you listen with curiosity before deciding what something means?',
    'What kind of warmth would help you feel most grounded this evening?',
  ],
  money: [
    'Which one number or bill would bring instant relief if you looked at it calmly today?',
    'What purchase or commitment can wait 24 hours without costing you anything?',
    'What steady habit matters more than a quick win this week?',
  ],
  family: [
    'Where can you stay kind and steady without trying to fix everyone’s mood?',
    'What boundary would protect your energy while keeping the door warm?',
    'Which small shared moment would mean more than a long explanation today?',
  ],
  decision: [
    'Which small experiment could test your leading option before you commit?',
    'What would you choose if you did not have to justify it to anyone else?',
    'What single fact is still missing before this choice feels clear?',
  ],
  stuck: [
    'What is the smallest, easiest step that would gently restart your momentum?',
    'What can you put down today so you have room to breathe?',
    'When did you last feel even slightly at ease, and what was present then?',
  ],
};

export function isValidMoodLabel(value: unknown): value is MoodLabel {
  return typeof value === 'string' && MOOD_SET.has(value);
}

export function buildDailyDocId(uid: string, dateIst: string): string {
  return `${uid}_${dateIst}`;
}

function summarizeChartFactsForPrompt(
  chart: ChartResult | null
): Record<string, string | number | boolean | null> {
  if (!chart) return {};
  const subset: Record<string, string | number | boolean | null> = {};
  const priorityPrefixes = [
    'ASC_SIGN',
    'MOON_SIGN',
    'DAILY_',
    'TRANSIT_JUPITER_CURRENT',
    'TRANSIT_SATURN_CURRENT',
    'TRANSIT_RAHU_CURRENT',
    'DASHA_CURRENT',
    'LIFE_PATH_NUMBER',
    'SADE_SATI_ACTIVE',
  ];

  for (const [id, fact] of Object.entries(chart.chartFacts)) {
    if (priorityPrefixes.some((p) => id === p || id.startsWith(p))) {
      subset[id] = fact.value;
    }
  }

  return subset;
}

export interface DailyNoteValidationResult {
  valid: boolean;
  reason: string | null;
  cleaned?: {
    title: string;
    body: string[];
    action: string;
    reflectionQuestion: string;
    factIds: string[];
  };
}

export function validateDailyNotePayload(
  raw: RawDailyNotePayload,
  chartFacts: Record<string, ChartFact>
): DailyNoteValidationResult {
  const title = typeof raw.title === 'string' ? raw.title.trim().replace(/\s+/g, ' ') : '';
  const bodyRaw = Array.isArray(raw.body)
    ? raw.body
        .filter((line): line is string => typeof line === 'string')
        .map((line) => line.trim().replace(/\s+/g, ' '))
        .filter(Boolean)
    : [];
  const action = typeof raw.action === 'string' ? raw.action.trim().replace(/\s+/g, ' ') : '';
  const reflectionQuestion =
    typeof raw.reflectionQuestion === 'string'
      ? raw.reflectionQuestion.trim().replace(/\s+/g, ' ')
      : '';
  const factIdsRaw = Array.isArray(raw.factIds)
    ? raw.factIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];

  if (!title) return {valid: false, reason: 'title is empty'};
  if (countWords(title) > 8) {
    return {valid: false, reason: `title exceeds 8 words (${countWords(title)} words)`};
  }
  if (bodyRaw.length < 2 || bodyRaw.length > 3) {
    return {valid: false, reason: `body must have 2 to 3 lines (got ${bodyRaw.length})`};
  }
  if (!action || action.length > 220) {
    return {valid: false, reason: 'action is empty or too long'};
  }
  if (!reflectionQuestion || reflectionQuestion.length > 220) {
    return {valid: false, reason: 'reflectionQuestion is empty or too long'};
  }

  const validFactKeySet = new Set(Object.keys(chartFacts));
  const hasChartFacts = validFactKeySet.size > 0;
  const uniqueFactIds = Array.from(new Set(factIdsRaw));

  if (hasChartFacts) {
    if (uniqueFactIds.length === 0) {
      return {valid: false, reason: 'missing factIds'};
    }
    const unknownId = uniqueFactIds.find((id) => !validFactKeySet.has(id));
    if (unknownId) {
      return {valid: false, reason: `unknown factId "${unknownId}"`};
    }
  }

  const fieldMap: Record<string, string> = {
    title,
    action,
    reflectionQuestion,
  };
  bodyRaw.forEach((line, idx) => {
    fieldMap[`body[${idx}]`] = line;
  });

  // Safety module scan (medical, legal, financial, death/harm, fear, guarantee, jargon)
  const safetyFlags = scanTextSafety(fieldMap);
  if (safetyFlags.length > 0) {
    return {
      valid: false,
      reason: `safety violation [${safetyFlags[0].category}]: "${safetyFlags[0].matchedTerm}"`,
    };
  }

  // Summary validator checks (forbidden terms + ungrounded astrological claims)
  for (const [field, text] of Object.entries(fieldMap)) {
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
    cleaned: {
      title,
      body: bodyRaw,
      action,
      reflectionQuestion,
      factIds: uniqueFactIds,
    },
  };
}

export async function callGeminiDailyNoteApi(
  userPrompt: string
): Promise<{payload: RawDailyNotePayload; model: string}> {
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

  const model = process.env.GEMINI_DAILY_MODEL?.trim() || GEMINI_DAILY_MODEL;
  const supportsTemperature = !/^gemini-4-(hydrogen|neon|argon|carbon)$/.test(model);

  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction: DAILY_NOTE_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      ...(supportsTemperature ? {temperature: GEMINI_DAILY_TEMPERATURE} : {}),
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Max 8 words, warm and grounded title for today.',
          },
          body: {
            type: Type.ARRAY,
            items: {type: Type.STRING},
            description: '2 to 3 short, calm real-life-first sentences.',
          },
          action: {
            type: Type.STRING,
            description: 'One small practical action for today.',
          },
          reflectionQuestion: {
            type: Type.STRING,
            description: 'One calm reflection question for today.',
          },
          factIds: {
            type: Type.ARRAY,
            items: {type: Type.STRING},
            description: '1 to 3 exact fact IDs from chartFacts.',
          },
        },
        required: ['title', 'body', 'action', 'reflectionQuestion', 'factIds'],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty daily note response.');
  }

  const parsed = JSON.parse(rawText) as RawDailyNotePayload;
  return {payload: parsed, model};
}

function trimTitleTo8Words(text: string): string {
  const words = text.trim().replace(/[.!?]+$/, '').split(/\s+/).filter(Boolean);
  if (words.length <= 8) return words.join(' ');
  return words.slice(0, 8).join(' ');
}

function pickFallbackReflection(situation: SituationKey, dateIst: string): string {
  const list = SITUATION_REFLECTIONS[situation] ?? SITUATION_REFLECTIONS.career;
  const seed = dateIst.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return list[seed % list.length];
}

function buildFallbackDailyNoteContent(
  bundle: ContentBundle,
  situation: SituationKey,
  dateIst: string,
  recentMoods: MoodRecord[],
  chartFacts: Record<string, ChartFact>
): {
  title: string;
  body: string[];
  action: string;
  reflectionQuestion: string;
  goodHour: string;
  goodHourLabel: string;
  factIds: string[];
} {
  const row = pickDailyNoteForDate(bundle, situation, dateIst);
  const latestMood = recentMoods[0]?.mood ?? null;
  const isLowEnergy = latestMood === 'Low' || latestMood === 'Stretched';

  const body: string[] = [row.insight];
  if (isLowEnergy) {
    body.push('You have been carrying a heavier stretch lately, so keep your pace gentle today.');
  } else if (latestMood === 'Hopeful' || latestMood === 'Calm') {
    body.push('Your steadier energy lately makes this a good day for one clear, unhurried move.');
  } else {
    body.push('Take today one quiet step at a time rather than trying to settle everything at once.');
  }

  const factIds: string[] = [];
  if (chartFacts.DAILY_MOON_SIGN) factIds.push('DAILY_MOON_SIGN');
  if (chartFacts.MOON_SIGN) factIds.push('MOON_SIGN');

  return {
    title: trimTitleTo8Words(row.line),
    body,
    action: isLowEnergy ? row.low_energy_action : row.action,
    reflectionQuestion: pickFallbackReflection(situation, dateIst),
    goodHour: row.hour_window || '10:30 – 11:45 AM',
    goodHourLabel: row.good_hour_label || 'Best for a calm conversation',
    factIds,
  };
}

async function persistDailyNote(note: DailyNoteRecord): Promise<boolean> {
  dailyNotesMemory.set(note.id, note);
  try {
    const db = getAdminDb();
    await db.collection('dailyNotes').doc(note.id).set(note, {merge: false});
    return true;
  } catch {
    return false;
  }
}

async function persistMood(record: MoodRecord): Promise<boolean> {
  moodsMemory.set(record.id, record);
  try {
    const db = getAdminDb();
    await db.collection('moods').doc(record.id).set(record, {merge: false});
    return true;
  } catch {
    return false;
  }
}

async function getDailyNoteById(docId: string): Promise<DailyNoteRecord | null> {
  const mem = dailyNotesMemory.get(docId);
  if (mem) return mem;

  try {
    const db = getAdminDb();
    const snap = await db.collection('dailyNotes').doc(docId).get();
    if (snap.exists) {
      const data = snap.data() as DailyNoteRecord;
      dailyNotesMemory.set(docId, data);
      return data;
    }
  } catch {
    // Graceful fallback when Admin Firestore IAM is unavailable in preview
  }
  return null;
}

async function loadUserDailyNotes(uid: string): Promise<DailyNoteRecord[]> {
  const merged = new Map<string, DailyNoteRecord>();
  for (const note of dailyNotesMemory.values()) {
    if (note.uid === uid) {
      merged.set(note.id, note);
    }
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('dailyNotes').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as DailyNoteRecord;
      const id = data.id || docSnap.id;
      merged.set(id, data);
      dailyNotesMemory.set(id, data);
    }
  } catch {
    // Graceful memory fallback
  }

  return Array.from(merged.values()).sort((a, b) => b.dateIst.localeCompare(a.dateIst));
}

async function loadUserMoods(uid: string): Promise<MoodRecord[]> {
  const merged = new Map<string, MoodRecord>();
  for (const rec of moodsMemory.values()) {
    if (rec.uid === uid) {
      merged.set(rec.id, rec);
    }
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('moods').where('uid', '==', uid).get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as MoodRecord;
      const id = data.id || docSnap.id;
      merged.set(id, data);
      moodsMemory.set(id, data);
    }
  } catch {
    // Graceful memory fallback
  }

  return Array.from(merged.values()).sort((a, b) => b.dateIst.localeCompare(a.dateIst));
}

async function resolveChartForDailyNote(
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
      // Fall back to any cached chart
    }
  }

  const existing = await getAnyCachedUserChart(uid);
  if (!existing) return null;

  // Recompute daily transits cleanly if cached chart is from another day
  if (existing.asOfDate !== dateIst && existing.input) {
    try {
      const updated = computeChart({...existing.input, asOfDate: dateIst});
      await saveUserChartCache(uid, updated);
      return updated;
    } catch {
      return existing;
    }
  }

  return existing;
}

export async function getDailyStatus(
  uid: string,
  now: Date = new Date()
): Promise<DailyStatusResponse> {
  const todayIst = getIstDateString(now);
  const [notes, moods] = await Promise.all([loadUserDailyNotes(uid), loadUserMoods(uid)]);

  const openedDates = notes.filter((n) => Boolean(n.readAt)).map((n) => n.dateIst);
  const streak = computeConsecutiveStreak(openedDates, todayIst);
  if (streak >= STREAK_REWARD_DAYS) {
    timingRewardMemory.add(uid);
  }

  const weekDots = buildIstWeekDots(openedDates, now);
  const todayNote = notes.find((n) => n.dateIst === todayIst) ?? null;
  const todayMood = moods.find((m) => m.dateIst === todayIst) ?? null;
  const recentMoods = moods.slice(0, 3);
  const timingCheckUnlocked = streak >= STREAK_REWARD_DAYS || timingRewardMemory.has(uid);

  return {
    todayIst,
    todayDateLabel: formatIstDateLabel(todayIst),
    todayNote,
    todayMood,
    recentMoods,
    streak,
    weekDots,
    timingCheckUnlocked,
    daysToReward: timingCheckUnlocked ? 0 : Math.max(0, STREAK_REWARD_DAYS - streak),
  };
}

export async function openOrGenerateDailyNote(
  input: OpenDailyNoteInput,
  hooks?: DailyNoteHooks
): Promise<OpenDailyNoteResponse> {
  const now = input.now ?? new Date();
  const dateIst = getIstDateString(now);
  const docId = buildDailyDocId(input.uid, dateIst);

  // 1. Check cache first (one note per user per IST day)
  const existing = await getDailyNoteById(docId);
  if (existing) {
    let note = existing;
    if (!note.readAt) {
      note = {
        ...note,
        readAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      await persistDailyNote(note);
    }
    const status = await getDailyStatus(input.uid, now);
    return {note, cached: true, status};
  }

  // 2. Gather inputs: chartFacts + today's transits + situation + last 3 moods
  const [{bundle}, chart, allMoods] = await Promise.all([
    getContentBundle(false),
    resolveChartForDailyNote(input.uid, dateIst, input.chartInput),
    loadUserMoods(input.uid),
  ]);

  const recentMoods = allMoods.filter((m) => m.dateIst < dateIst).slice(0, 3);
  const situationRow = getSituationRow(bundle, input.situation);
  const ctxMeta = getContextLabelsAndChips(bundle, input.situation, input.contextAnswers ?? [0, 0, 0]);
  const chartFacts = chart?.chartFacts ?? {};
  const fallbackContent = buildFallbackDailyNoteContent(
    bundle,
    input.situation,
    dateIst,
    recentMoods,
    chartFacts
  );

  let chosen = fallbackContent;
  let source: 'gemini' | 'content_fallback' = 'content_fallback';
  let modelUsed: string | null = null;

  const caller = hooks?.geminiCaller ?? (process.env.GEMINI_API_KEY?.trim() ? callGeminiDailyNoteApi : null);

  if (caller) {
    const promptPayload = {
      dateIst,
      situation: situationRow.label,
      contextChips: ctxMeta.chips,
      last3Moods: recentMoods.map((m) => ({date: m.dateIst, mood: m.mood})),
      todayTransits: chart
        ? {
            moonSign: chart.daily.moonSign,
            supportiveDay: chart.daily.taraBala.quality === 'supportive',
            cautiousMoonDay: chart.daily.chandrashtama,
            sadeSatiActive: chart.transits.sadeSati.active,
          }
        : null,
      chartFacts: summarizeChartFactsForPrompt(chart),
    };

    const userPrompt = [
      'Write today’s calm daily note using ONLY these inputs:',
      JSON.stringify(promptPayload, null, 2),
      'Return ONLY valid JSON with title (max 8 words), body (2-3 short lines), action, reflectionQuestion, and factIds.',
    ].join('\n\n');

    try {
      const result = await caller(userPrompt);
      const validation = validateDailyNotePayload(result.payload, chartFacts);
      if (validation.valid && validation.cleaned) {
        chosen = {
          ...fallbackContent,
          ...validation.cleaned,
        };
        source = 'gemini';
        modelUsed = result.model;
      }
    } catch {
      // Fall back cleanly to content store row
    }
  }

  const nowIso = now.toISOString();
  const record: DailyNoteRecord = {
    id: docId,
    uid: input.uid,
    dateIst,
    dateLabel: formatIstDateLabel(dateIst),
    situation: input.situation,
    title: chosen.title,
    body: chosen.body,
    action: chosen.action,
    reflectionQuestion: chosen.reflectionQuestion,
    goodHour: chosen.goodHour,
    goodHourLabel: chosen.goodHourLabel,
    factIds: chosen.factIds,
    source,
    model: modelUsed,
    readAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await persistDailyNote(record);
  const status = await getDailyStatus(input.uid, now);
  return {note: record, cached: false, status};
}

export async function saveDailyMood(
  uid: string,
  mood: MoodLabel,
  now: Date = new Date()
): Promise<SaveMoodResponse> {
  if (!isValidMoodLabel(mood)) {
    throw new Error(`Invalid mood. Choose one of: ${MOOD_OPTIONS.join(', ')}.`);
  }

  const dateIst = getIstDateString(now);
  const docId = buildDailyDocId(uid, dateIst);
  const nowIso = now.toISOString();

  const existing = moodsMemory.get(docId);
  const record: MoodRecord = {
    id: docId,
    uid,
    dateIst,
    mood,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  await persistMood(record);
  const status = await getDailyStatus(uid, now);
  return {mood: record, status};
}

export async function listAllDailyNotes(): Promise<DailyNoteRecord[]> {
  const merged = new Map<string, DailyNoteRecord>();
  for (const note of dailyNotesMemory.values()) {
    merged.set(note.id, note);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('dailyNotes').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as DailyNoteRecord;
      const id = data.id || docSnap.id;
      const rec = {...data, id};
      merged.set(id, rec);
      dailyNotesMemory.set(id, rec);
    }
  } catch {
    // Graceful memory fallback
  }
  return Array.from(merged.values()).sort((a, b) => b.dateIst.localeCompare(a.dateIst));
}

export async function listAllMoods(): Promise<MoodRecord[]> {
  const merged = new Map<string, MoodRecord>();
  for (const mood of moodsMemory.values()) {
    merged.set(mood.id, mood);
  }
  try {
    const db = getAdminDb();
    const snap = await db.collection('moods').get();
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as MoodRecord;
      const id = data.id || docSnap.id;
      const rec = {...data, id};
      merged.set(id, rec);
      moodsMemory.set(id, rec);
    }
  } catch {
    // Graceful memory fallback
  }
  return Array.from(merged.values()).sort((a, b) => b.dateIst.localeCompare(a.dateIst));
}

export async function listUserMoodsLastNDays(
  uid: string,
  days = 14,
  now: Date = new Date()
): Promise<MoodRecord[]> {
  const moods = await loadUserMoods(uid);
  const cutoffDate = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const cutoffIst = getIstDateString(cutoffDate);
  return moods.filter((m) => m.dateIst >= cutoffIst);
}

export async function deleteUserDailyData(uid: string): Promise<void> {
  for (const [id, note] of dailyNotesMemory.entries()) {
    if (note.uid === uid) dailyNotesMemory.delete(id);
  }
  for (const [id, mood] of moodsMemory.entries()) {
    if (mood.uid === uid) moodsMemory.delete(id);
  }
  timingRewardMemory.delete(uid);

  try {
    const db = getAdminDb();
    const [noteSnap, moodSnap] = await Promise.all([
      db.collection('dailyNotes').where('uid', '==', uid).get(),
      db.collection('moods').where('uid', '==', uid).get(),
    ]);
    for (const d of noteSnap.docs) await d.ref.delete();
    for (const d of moodSnap.docs) await d.ref.delete();
  } catch {
    // Best-effort cleanup
  }
}

export function resetDailyMemoryForTest(): void {
  dailyNotesMemory.clear();
  moodsMemory.clear();
  timingRewardMemory.clear();
}
