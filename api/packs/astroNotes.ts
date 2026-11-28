import {GoogleGenAI, Type} from '@google/genai';
import type {ChartFact} from '../../src/types/chart.ts';
import type {SituationKey} from '../../src/types/divtara.ts';
import type {AstroNote} from '../../src/types/pack.ts';

export const GEMINI_ASTRO_NOTES_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_ASTRO_NOTES_TEMPERATURE = 0.3;

export interface RawAstroNotesPayload {
  notes?: unknown;
}

export type AstroNotesCaller = (
  userPrompt: string
) => Promise<{payload: RawAstroNotesPayload; model: string}>;

export const GEMINI_ASTRO_NOTES_SYSTEM_PROMPT = `You prepare internal grounded chart notes for Divtara's Clarity Pack writer.

STRICT RULES:
1. Use ONLY the facts provided in "chartFacts". Never invent, estimate, or compute any sign, house, planet, or date.
2. Output ONLY valid JSON: { "notes": [{ "theme": "string", "text": "string", "factIds": ["EXACT_FACT_ID"] }] }.
3. Produce 4 to 5 concise, plain-language observations directly relevant to the user's situation and real-life context.
4. Every single note MUST cite 1 to 3 exact fact IDs that exist verbatim in "chartFacts".
5. NEVER name any astrology system or raw jargon: no Vedic, Jyotish, Sidereal, Lahiri, Tropical, Western, Vimshottari, Parashari, Jaimini, KP, Ayanamsa, Whole-sign, Nakshatra, Dasha, Mahadasha, Antardasha, Pratyantardasha, Sade Sati, Tara Bala, Chandrashtama, Kundli, Dosha, Manglik, Kaal Sarp, Tarot.
6. Respect real-life context first. Keep tone calm, practical, dignified, and probability-based ("leans toward", "supports", "asks for patience"). No fear, no guarantees ("will", "guaranteed", "destined"), no medical/legal/financial predictions.`;

const BANNED_NOTE_TERMS: RegExp[] = [
  /\bvedic\b/i,
  /\bjyotish\b/i,
  /\bsidereal\b/i,
  /\blahiri\b/i,
  /\btropical\b/i,
  /\bwestern astrology\b/i,
  /\bvimshottari\b/i,
  /\bparashari\b/i,
  /\bjaimini\b/i,
  /\bkp\b/i,
  /\bayanamsa\b/i,
  /\bwhole[- ]sign\b/i,
  /\bnakshatra\b/i,
  /\bmahadasha\b/i,
  /\bantardasha\b/i,
  /\bpratyantardasha\b/i,
  /\bdasha\b/i,
  /\bsade\s*sati\b/i,
  /\btara\s*bala\b/i,
  /\bchandrashtama\b/i,
  /\bkundli\b/i,
  /\bdosha\b/i,
  /\bmanglik\b/i,
  /\bkaal\s*sarp\b/i,
  /\btarot\b/i,
  /\bguaranteed\b/i,
  /\bdestined\b/i,
  /\bdoomed\b/i,
  /\bcursed?\b/i,
  /\bdeath\b/i,
  /\baccident\b/i,
  /\bremedy\b/i,
  /\bremedies\b/i,
  /\bgemstone\b/i,
  /\bpuja\b/i,
];

const ALL_SIGNS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
];

function collectPresentSigns(chartFacts: Record<string, ChartFact>): Set<string> {
  const present = new Set<string>();
  for (const [id, fact] of Object.entries(chartFacts)) {
    const val = typeof fact.value === 'string' ? fact.value.toLowerCase() : '';
    if (
      (id === 'ASC_SIGN' ||
        id === 'MOON_SIGN' ||
        (id.startsWith('PL_') && id.endsWith('_SIGN')) ||
        (id.startsWith('TRANSIT_') && id.endsWith('_CURRENT_SIGN'))) &&
      ALL_SIGNS.includes(val)
    ) {
      present.add(val);
    }
  }
  return present;
}

export interface AstroNotesValidationResult {
  validNotes: AstroNote[];
  droppedCount: number;
  reasons: string[];
}

/**
 * Validator for Step 7C(3):
 * Drops any note citing unknown/empty factIds, banned system/fear terms, or ungrounded zodiac signs.
 */
export function validateAstroNotes(
  raw: RawAstroNotesPayload,
  chartFacts: Record<string, ChartFact>
): AstroNotesValidationResult {
  const validIds = new Set(Object.keys(chartFacts));
  const presentSigns = collectPresentSigns(chartFacts);
  const validNotes: AstroNote[] = [];
  const reasons: string[] = [];
  let droppedCount = 0;

  if (!Array.isArray(raw.notes)) {
    return {validNotes: [], droppedCount: 1, reasons: ['notes is not an array']};
  }

  for (const entry of raw.notes) {
    if (!entry || typeof entry !== 'object') {
      droppedCount++;
      reasons.push('non-object note entry');
      continue;
    }
    const rec = entry as Record<string, unknown>;
    const theme =
      typeof rec.theme === 'string' && rec.theme.trim()
        ? rec.theme.trim().slice(0, 50)
        : 'Pattern';
    const text = typeof rec.text === 'string' ? rec.text.trim().replace(/\s+/g, ' ') : '';
    const factIds = Array.isArray(rec.factIds)
      ? rec.factIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];

    if (!text) {
      droppedCount++;
      reasons.push('empty note text');
      continue;
    }

    if (factIds.length === 0 || factIds.some((id) => !validIds.has(id))) {
      droppedCount++;
      const unknown = factIds.filter((id) => !validIds.has(id));
      reasons.push(
        factIds.length === 0
          ? 'missing factIds'
          : `unknown factIds: ${unknown.join(', ')}`
      );
      continue;
    }

    const bannedHit = BANNED_NOTE_TERMS.find((re) => re.test(text) || re.test(theme));
    if (bannedHit) {
      droppedCount++;
      reasons.push(`banned term matched (${bannedHit.source})`);
      continue;
    }

    const lowerText = text.toLowerCase();
    const ungroundedSign = ALL_SIGNS.find(
      (sign) => new RegExp(`\\b${sign}\\b`, 'i').test(lowerText) && !presentSigns.has(sign)
    );
    if (ungroundedSign) {
      droppedCount++;
      reasons.push(`ungrounded zodiac sign "${ungroundedSign}"`);
      continue;
    }

    validNotes.push({
      theme,
      text: text.slice(0, 240),
      factIds: Array.from(new Set(factIds)),
    });
  }

  return {
    validNotes: validNotes.slice(0, 5),
    droppedCount,
    reasons,
  };
}

export function buildAstroNotesUserPrompt(params: {
  situation: SituationKey;
  situationLabel: string;
  contextPairs: {question: string; answer: string; chip: string}[];
  note: string;
  chartFacts: Record<string, ChartFact>;
  retryReason?: string;
}): string {
  const compactFacts: Record<
    string,
    {label: string; value: string | number | boolean | null; confidence: string}
  > = {};

  for (const [id, fact] of Object.entries(params.chartFacts)) {
    if (
      id.startsWith('ASC_') ||
      id.endsWith('_SIGN') ||
      id.endsWith('_HOUSE') ||
      id.startsWith('MOON_') ||
      id.startsWith('DASHA_CURRENT_') ||
      id.startsWith('DASHA_NEXT_AD_1') ||
      id.startsWith('TRANSIT_') ||
      id === 'LIFE_PATH_NUMBER' ||
      id === 'META_TIME_CONFIDENCE'
    ) {
      compactFacts[id] = {
        label: fact.label,
        value: fact.value,
        confidence: fact.confidence,
      };
    }
  }

  const lines = [
    `SITUATION: ${params.situationLabel} (${params.situation})`,
    `USER CONTEXT (real-life facts come first):`,
    ...params.contextPairs.map((p) => `- ${p.question} ${p.answer}`),
  ];
  if (params.note.trim()) {
    lines.push(`- User note: ${params.note.trim()}`);
  }
  lines.push(
    '',
    'VERIFIED CHART FACTS (cite ONLY exact keys from this JSON in factIds):',
    JSON.stringify(compactFacts, null, 2)
  );

  if (params.retryReason) {
    lines.push(
      '',
      `PREVIOUS ATTEMPT HAD DROPPED NOTES: ${params.retryReason}`,
      'Regenerate 4 clean plain-language notes citing ONLY exact factIds above, with zero astrology system names or banned terms.'
    );
  }
  return lines.join('\n');
}

export async function callGeminiAstroNotesApi(
  userPrompt: string
): Promise<{payload: RawAstroNotesPayload; model: string}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Secrets.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const model = process.env.GEMINI_ASTRO_NOTES_MODEL?.trim() || GEMINI_ASTRO_NOTES_MODEL;
  const supportsTemperature = !/^gemini-4-(hydrogen|neon|argon|carbon)$/.test(model);

  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction: GEMINI_ASTRO_NOTES_SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      ...(supportsTemperature ? {temperature: GEMINI_ASTRO_NOTES_TEMPERATURE} : {}),
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          notes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                theme: {type: Type.STRING},
                text: {type: Type.STRING},
                factIds: {type: Type.ARRAY, items: {type: Type.STRING}},
              },
              required: ['theme', 'text', 'factIds'],
            },
          },
        },
        required: ['notes'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini astro notes returned empty text.');
  }
  return {payload: JSON.parse(rawText) as RawAstroNotesPayload, model};
}

/**
 * Deterministic fact-grounded fallback notes used ONLY when GEMINI_API_KEY is unavailable
 * or both attempts fail, ensuring every note still cites real chartFacts IDs with zero jargon.
 */
export function buildDeterministicFallbackNotes(
  chartFacts: Record<string, ChartFact>
): AstroNote[] {
  const notes: AstroNote[] = [];

  if (chartFacts.ASC_SIGN && chartFacts.ASC_SIGN.confidence === 'high') {
    notes.push({
      theme: 'Pace and presence',
      text: `With ${chartFacts.ASC_SIGN.value} rising, your clearest progress comes from deliberate groundwork rather than rushed commitments.`,
      factIds: ['ASC_SIGN'],
    });
  }

  if (chartFacts.PL_MOON_SIGN) {
    notes.push({
      theme: 'Emotional rhythm',
      text: `Your Moon in ${chartFacts.PL_MOON_SIGN.value} means you sense nuance quickly and decide best after a quiet pause.`,
      factIds: ['PL_MOON_SIGN'],
    });
  }

  if (chartFacts.LIFE_PATH_NUMBER) {
    notes.push({
      theme: 'Working style',
      text: `Life number ${chartFacts.LIFE_PATH_NUMBER.value} supports steady, verifiable steps you can measure week by week.`,
      factIds: ['LIFE_PATH_NUMBER'],
    });
  }

  if (chartFacts.DASHA_CURRENT_MD && chartFacts.DASHA_CURRENT_AD) {
    notes.push({
      theme: 'Current chapter',
      text: 'This longer stretch favours patience, clear boundaries, and testing options with real proof before deciding.',
      factIds: ['DASHA_CURRENT_MD', 'DASHA_CURRENT_AD'],
    });
  }

  return notes.slice(0, 4);
}

/**
 * Runs Steps 2 & 3 of the Clarity Pack pipeline:
 * Gemini astro notes -> strict factId & banned-term validator -> retry once if needed.
 */
export async function generateValidatedAstroNotes(
  params: {
    situation: SituationKey;
    situationLabel: string;
    contextPairs: {question: string; answer: string; chip: string}[];
    note: string;
    chartFacts: Record<string, ChartFact>;
  },
  customCaller?: AstroNotesCaller
): Promise<{
  notes: AstroNote[];
  droppedCount: number;
  retried: boolean;
  warning: string | null;
}> {
  const caller = customCaller ?? callGeminiAstroNotesApi;
  let totalDropped = 0;
  let retried = false;

  try {
    const firstPrompt = buildAstroNotesUserPrompt(params);
    const firstResp = await caller(firstPrompt);
    let validation = validateAstroNotes(firstResp.payload, params.chartFacts);
    totalDropped += validation.droppedCount;

    if (validation.validNotes.length < 2 || validation.droppedCount > 0) {
      retried = true;
      const retryPrompt = buildAstroNotesUserPrompt({
        ...params,
        retryReason: validation.reasons.join('; ') || 'Fewer than 2 valid grounded notes.',
      });
      const retryResp = await caller(retryPrompt);
      const retryValidation = validateAstroNotes(retryResp.payload, params.chartFacts);
      totalDropped += retryValidation.droppedCount;

      // Prefer retry if it produced at least as many valid notes
      if (retryValidation.validNotes.length >= validation.validNotes.length) {
        validation = retryValidation;
      }
    }

    if (validation.validNotes.length > 0) {
      return {
        notes: validation.validNotes,
        droppedCount: totalDropped,
        retried,
        warning: null,
      };
    }

    return {
      notes: buildDeterministicFallbackNotes(params.chartFacts),
      droppedCount: totalDropped,
      retried,
      warning: 'All AI astro notes failed fact-ID validation; used deterministic chart facts.',
    };
  } catch (err) {
    return {
      notes: buildDeterministicFallbackNotes(params.chartFacts),
      droppedCount: totalDropped,
      retried,
      warning:
        err instanceof Error
          ? err.message
          : 'Gemini astro notes unavailable; used deterministic chart facts.',
    };
  }
}
