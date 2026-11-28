import {GoogleGenAI, Type} from '@google/genai';
import type {PlaybookRow, TarotRow} from '../../src/types/content.ts';
import type {SituationKey} from '../../src/types/divtara.ts';
import type {AstroNote, PackOption, PackPlanContent, PackStep, SafetyFlag} from '../../src/types/pack.ts';
import type {PackSafetyRewriter} from './safety.ts';

export const CLAUDE_PLAN_MODEL = 'claude-sonnet-4-5';
export const GEMINI_PLAN_MODEL = 'gemini-3.1-flash-lite';

export interface PlanWriterInput {
  situation: SituationKey;
  situationLabel: string;
  userStatus: string;
  contextPairs: {question: string; answer: string; chip: string}[];
  userNote: string;
  astroNotes: AstroNote[];
  playbook: PlaybookRow;
  tarotCard: TarotRow;
}

export interface PlanWriterResult {
  plan: PackPlanContent;
  writerProvider: 'claude-sonnet-4-5' | 'gemini-3.1-flash-lite' | 'fallback_playbook';
  warning: string | null;
}

export type PlanWriterHook = (input: PlanWriterInput) => Promise<PlanWriterResult>;

const PLAN_WRITER_SYSTEM_PROMPT = `You write a calm, practical Clarity Pack for Divtara.

STRICT RULES:
1. Output ONLY valid JSON matching the exact schema requested. No markdown fences, no commentary.
2. Real-life facts ALWAYS come first. Never contradict the user's current status or context.
3. Tone: warm, calm, grounded, practical, dignified. Zero fear, zero fatalism, zero hype, zero guarantees ("will", "guaranteed", "destined", "cannot fail").
4. NEVER give medical diagnoses/cures, legal verdicts/advice, or stock/crypto/financial certainty. NEVER mention death, serious accidents, curses, or doom.
5. NEVER show astrology system names or raw jargon: NO Vedic, Jyotish, Sidereal, Lahiri, Tropical, Western, Vimshottari, Parashari, Whole-sign, Nakshatra, Dasha, Mahadasha, Antardasha, Pratyantardasha, Sade Sati, Tara Bala, Chandrashtama, Kundli, Dosha, Manglik, Kaal Sarp, Tarot.
6. Translate chart notes into gentle, human timing and temperament observations only.
7. Output structure:
   - headline: max 14 words, calm and specific to their situation.
   - whatIsHappening: array of EXACTLY 3 concise plain-language lines, starting with the user's real-life situation first.
   - options: array of EXACTLY 3 distinct realistic options, each with { title, summary, upside, tradeOff }.
   - sevenDayPlan: array of EXACTLY 5 concrete, tickable small steps across the next 7 days, each with { dayLabel (e.g. "Day 1", "Day 2", "Days 3–4", "Day 5", "Days 6–7"), text }. Ground these in the provided practice playbook.
   - whatToAvoid: array of 3 short practical cautions (calm, never fearful).
   - checkInQuestion: 1 warm, specific question to revisit in 7 days.`;

function buildPlanWriterUserPrompt(input: PlanWriterInput): string {
  const lines = [
    `SITUATION: ${input.situationLabel} (stage: ${input.userStatus || 'current'})`,
    'USER REAL-LIFE CONTEXT (facts come first):',
    ...input.contextPairs.map((p) => `- ${p.question} ${p.answer}`),
  ];
  if (input.userNote.trim()) {
    lines.push(`- User note: ${input.userNote.trim()}`);
  }

  lines.push(
    '',
    'GROUNDED TIMING & TEMPERAMENT NOTES (use in plain language only; never copy jargon):',
    ...input.astroNotes.map((n, i) => `${i + 1}. [${n.theme}] ${n.text}`),
    '',
    `PRACTICE PLAYBOOK (coach type: ${input.playbook.coach_type}):`,
    `- Step 1: ${input.playbook.step_1} (${input.playbook.due_1})`,
    `- Step 2: ${input.playbook.step_2} (${input.playbook.due_2})`,
    `- Step 3: ${input.playbook.step_3} (${input.playbook.due_3})`,
    `- Ongoing practice: ${input.playbook.practice}`,
    '',
    'REFLECTION PROMPT (weave gently into perspective, never call it tarot):',
    `- Card theme: ${input.tarotCard.card}`,
    `- Reflection question: ${input.tarotCard.reflection}`,
    '',
    'Return ONLY JSON with keys: headline, whatIsHappening (3 strings), options (3 objects with title, summary, upside, tradeOff), sevenDayPlan (5 objects with dayLabel, text), whatToAvoid (3 strings), checkInQuestion (string).'
  );
  return lines.join('\n');
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function cleanString(value: unknown, fallback: string, maxLen = 220): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().replace(/\s+/g, ' ');
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

export function buildFallbackPackPlan(input: PlanWriterInput): PackPlanContent {
  const factsLine = input.contextPairs
    .slice(0, 2)
    .map((p) => p.chip || p.answer)
    .filter(Boolean)
    .join(', ');

  const firstAstro = input.astroNotes[0]?.text ?? 'This stretch rewards steady preparation over rushed commitments.';
  const secondAstro =
    input.astroNotes[1]?.text ??
    'Your clearest decisions come when you pair real-world proof with a calm pace.';

  const whatIsHappening: [string, string, string] = [
    factsLine
      ? `Right now your facts are clear: ${factsLine.toLowerCase()}. We start from where you actually stand.`
      : `We start from your real situation in ${input.situationLabel.toLowerCase()}, not from guesswork.`,
    firstAstro,
    secondAstro,
  ];

  const options: [PackOption, PackOption, PackOption] = [
    {
      title: 'Gather proof before committing',
      summary: 'Keep your current footing for the next two weeks while testing one real assumption.',
      upside: 'Protects stability and replaces speculation with firsthand facts.',
      tradeOff: 'Takes a little more patience before you see a visible change.',
    },
    {
      title: 'Take one small, reversible step',
      summary: 'Run a low-risk conversation or trial that moves you closer without burning bridges.',
      upside: 'Builds momentum and gives you real feedback within seven days.',
      tradeOff: 'Asks for one honest conversation you may have been postponing.',
    },
    {
      title: 'Pause and simplify your focus',
      summary: 'Set a clear date to decide and drop non-essential pressure until then.',
      upside: 'Restores calm energy so you do not decide out of fatigue.',
      tradeOff: 'Leaves the larger question open briefly while you steady your footing.',
    },
  ];

  const dayLabels = ['Day 1', 'Day 2', 'Days 3–4', 'Day 5', 'Days 6–7'];
  const stepTexts = [
    input.playbook.step_1,
    'Write down the one practical fact that would make your next choice clearer.',
    input.playbook.step_2,
    `Spend 10 quiet minutes reflecting on: ${input.tarotCard.reflection}`,
    input.playbook.step_3,
  ];

  const sevenDayPlan: [PackStep, PackStep, PackStep, PackStep, PackStep] = [
    {id: 'step_1', dayLabel: dayLabels[0], text: stepTexts[0], done: false},
    {id: 'step_2', dayLabel: dayLabels[1], text: stepTexts[1], done: false},
    {id: 'step_3', dayLabel: dayLabels[2], text: stepTexts[2], done: false},
    {id: 'step_4', dayLabel: dayLabels[3], text: stepTexts[3], done: false},
    {id: 'step_5', dayLabel: dayLabels[4], text: stepTexts[4], done: false},
  ];

  return {
    headline: `Steady steps for your ${input.situationLabel.toLowerCase()} choice this week.`,
    whatIsHappening,
    options,
    sevenDayPlan,
    whatToAvoid: [
      'Making a permanent decision on a tired or rushed evening.',
      'Collecting too many conflicting opinions instead of one real fact.',
      'Treating a slow stretch as a dead end rather than preparation time.',
    ],
    checkInQuestion: `After seven days, which small step gave you the clearest signal about your ${input.situationLabel.toLowerCase()} path?`,
  };
}

export function normalizePlanContent(raw: unknown, fallback: PackPlanContent): PackPlanContent {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const headline = cleanString(rec.headline, fallback.headline, 120);

  const rawHappening = Array.isArray(rec.whatIsHappening) ? rec.whatIsHappening : [];
  const whatIsHappening: [string, string, string] = [
    cleanString(rawHappening[0], fallback.whatIsHappening[0], 240),
    cleanString(rawHappening[1], fallback.whatIsHappening[1], 240),
    cleanString(rawHappening[2], fallback.whatIsHappening[2], 240),
  ];

  const rawOptions = Array.isArray(rec.options) ? rec.options : [];
  const normalizeOption = (idx: number): PackOption => {
    const item =
      rawOptions[idx] && typeof rawOptions[idx] === 'object'
        ? (rawOptions[idx] as Record<string, unknown>)
        : {};
    const fb = fallback.options[idx];
    return {
      title: cleanString(item.title, fb.title, 90),
      summary: cleanString(item.summary, fb.summary, 220),
      upside: cleanString(item.upside, fb.upside, 180),
      tradeOff: cleanString(item.tradeOff, fb.tradeOff, 180),
    };
  };
  const options: [PackOption, PackOption, PackOption] = [
    normalizeOption(0),
    normalizeOption(1),
    normalizeOption(2),
  ];

  const rawSteps = Array.isArray(rec.sevenDayPlan) ? rec.sevenDayPlan : [];
  const normalizeStep = (idx: number): PackStep => {
    const item =
      rawSteps[idx] && typeof rawSteps[idx] === 'object'
        ? (rawSteps[idx] as Record<string, unknown>)
        : {};
    const fb = fallback.sevenDayPlan[idx];
    return {
      id: `step_${idx + 1}`,
      dayLabel: cleanString(item.dayLabel, fb.dayLabel, 24),
      text: cleanString(item.text, fb.text, 200),
      done: false,
    };
  };
  const sevenDayPlan: [PackStep, PackStep, PackStep, PackStep, PackStep] = [
    normalizeStep(0),
    normalizeStep(1),
    normalizeStep(2),
    normalizeStep(3),
    normalizeStep(4),
  ];

  const rawAvoid = Array.isArray(rec.whatToAvoid)
    ? rec.whatToAvoid
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim().replace(/\s+/g, ' ').slice(0, 180))
        .slice(0, 4)
    : [];
  const whatToAvoid = rawAvoid.length >= 2 ? rawAvoid : fallback.whatToAvoid;

  const checkInQuestion = cleanString(rec.checkInQuestion, fallback.checkInQuestion, 200);

  return {
    headline,
    whatIsHappening,
    options,
    sevenDayPlan,
    whatToAvoid,
    checkInQuestion,
  };
}

async function callClaudePlanWriter(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string
): Promise<unknown> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_PLAN_MODEL?.trim() || CLAUDE_PLAN_MODEL,
      max_tokens: 1800,
      temperature: 0.3,
      system: systemPrompt,
      messages: [{role: 'user', content: userPrompt}],
    }),
  });

  if (!response.ok) {
    throw new Error(`Claude API returned HTTP ${response.status}.`);
  }

  const data = (await response.json()) as {
    content?: {type?: string; text?: string}[];
  };
  const textBlock = data.content?.find((b) => b.type === 'text' && typeof b.text === 'string');
  if (!textBlock?.text) {
    throw new Error('Claude returned an empty response.');
  }
  return JSON.parse(stripJsonFences(textBlock.text));
}

async function callGeminiPlanWriter(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string
): Promise<unknown> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const model = process.env.GEMINI_PLAN_MODEL?.trim() || GEMINI_PLAN_MODEL;
  const supportsTemperature = !/^gemini-4-(hydrogen|neon|argon|carbon)$/.test(model);

  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      ...(supportsTemperature ? {temperature: 0.3} : {}),
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: {type: Type.STRING},
          whatIsHappening: {type: Type.ARRAY, items: {type: Type.STRING}},
          options: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: {type: Type.STRING},
                summary: {type: Type.STRING},
                upside: {type: Type.STRING},
                tradeOff: {type: Type.STRING},
              },
              required: ['title', 'summary', 'upside', 'tradeOff'],
            },
          },
          sevenDayPlan: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dayLabel: {type: Type.STRING},
                text: {type: Type.STRING},
              },
              required: ['dayLabel', 'text'],
            },
          },
          whatToAvoid: {type: Type.ARRAY, items: {type: Type.STRING}},
          checkInQuestion: {type: Type.STRING},
        },
        required: [
          'headline',
          'whatIsHappening',
          'options',
          'sevenDayPlan',
          'whatToAvoid',
          'checkInQuestion',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini plan writer returned empty text.');
  }
  return JSON.parse(stripJsonFences(rawText));
}

/**
 * Step 7C(6): Clarity Pack Plan Writer.
 * Uses Claude (claude-sonnet-4-5) when ANTHROPIC_API_KEY is set;
 * otherwise uses Gemini (gemini-3.1-flash-lite) when GEMINI_API_KEY is set;
 * otherwise falls back cleanly to the deterministic playbook plan.
 */
export async function writeClarityPackPlan(input: PlanWriterInput): Promise<PlanWriterResult> {
  const fallback = buildFallbackPackPlan(input);
  const userPrompt = buildPlanWriterUserPrompt(input);

  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (anthropicKey) {
    try {
      const raw = await callClaudePlanWriter(PLAN_WRITER_SYSTEM_PROMPT, userPrompt, anthropicKey);
      return {
        plan: normalizePlanContent(raw, fallback),
        writerProvider: 'claude-sonnet-4-5',
        warning: null,
      };
    } catch (err) {
      // Fall through to Gemini if available, else playbook fallback
      if (geminiKey) {
        try {
          const raw = await callGeminiPlanWriter(PLAN_WRITER_SYSTEM_PROMPT, userPrompt, geminiKey);
          return {
            plan: normalizePlanContent(raw, fallback),
            writerProvider: 'gemini-3.1-flash-lite',
            warning: `Claude plan writer failed (${err instanceof Error ? err.message : 'error'}); fell back to Gemini.`,
          };
        } catch (gemErr) {
          return {
            plan: fallback,
            writerProvider: 'fallback_playbook',
            warning: `Plan writers unavailable (${gemErr instanceof Error ? gemErr.message : 'error'}); used calm playbook draft.`,
          };
        }
      }
      return {
        plan: fallback,
        writerProvider: 'fallback_playbook',
        warning: `Claude plan writer unavailable (${err instanceof Error ? err.message : 'error'}); used calm playbook draft.`,
      };
    }
  }

  if (geminiKey) {
    try {
      const raw = await callGeminiPlanWriter(PLAN_WRITER_SYSTEM_PROMPT, userPrompt, geminiKey);
      return {
        plan: normalizePlanContent(raw, fallback),
        writerProvider: 'gemini-3.1-flash-lite',
        warning: null,
      };
    } catch (err) {
      return {
        plan: fallback,
        writerProvider: 'fallback_playbook',
        warning: `Gemini plan writer unavailable (${err instanceof Error ? err.message : 'error'}); used calm playbook draft.`,
      };
    }
  }

  return {
    plan: fallback,
    writerProvider: 'fallback_playbook',
    warning: 'No ANTHROPIC_API_KEY or GEMINI_API_KEY configured; used calm playbook draft.',
  };
}

/**
 * Creates a single-pass safety rewriter for Step 7C(7) using Claude (if configured),
 * else Gemini (if configured), else returns undefined so flags remain for the guide.
 */
export function createSafetyRewriter(fallbackPlan: PackPlanContent): PackSafetyRewriter | undefined {
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!anthropicKey && !geminiKey) return undefined;

  return async (plan: PackPlanContent, flags: SafetyFlag[]): Promise<PackPlanContent> => {
    const rewriteSystem = `You are Divtara's safety editor. Rewrite the given Clarity Pack JSON to remove every flagged safety or jargon violation while keeping the structure identical and preserving the calm, practical guidance.
NEVER include medical diagnoses/cures, legal verdicts, financial/stock/crypto certainty, death/accidents, fear words, guarantees, or astrology system names/jargon.
Return ONLY valid JSON with the exact same keys.`;

    const rewritePrompt = [
      'SAFETY FLAGS DETECTED:',
      ...flags.map((f) => `- [${f.category}] in ${f.field}: matched "${f.matchedTerm}"`),
      '',
      'CURRENT PLAN JSON (rewrite flagged sentences cleanly):',
      JSON.stringify(plan, null, 2),
    ].join('\n');

    if (anthropicKey) {
      try {
        const raw = await callClaudePlanWriter(rewriteSystem, rewritePrompt, anthropicKey);
        return normalizePlanContent(raw, fallbackPlan);
      } catch {
        if (!geminiKey) {
          throw new Error('Claude safety rewriter failed and no GEMINI_API_KEY fallback is configured.');
        }
      }
    }

    const raw = await callGeminiPlanWriter(rewriteSystem, rewritePrompt, geminiKey!);
    return normalizePlanContent(raw, fallbackPlan);
  };
}
