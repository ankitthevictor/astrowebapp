import type {ChartFact} from '../../src/types/chart.ts';
import type {SituationKey} from '../../src/types/divtara.ts';

/**
 * Gemini "pattern" call system prompt for Divtara Step 6 Free Summary.
 * Enforces: chartFacts-only grounding, factId citations, <=14-word warm headline,
 * 2 plain-language whyFacts, no astrology system names, no fear/fatalism.
 */
export const GEMINI_PATTERN_SYSTEM_PROMPT = `You write the Free Summary pattern for Divtara ("Guidance, not guesswork.").

CORE RULES (MUST OBEY):
1. The user's real-life facts come FIRST and override the chart. Never contradict their stated status, work, or context.
2. Use ONLY the verified facts provided in "chartFacts". Never invent, calculate, or guess any planet position, sign, house, timing date, or life number.
3. Return ONLY valid JSON matching the exact schema:
   {
     "headline": "string (maximum 14 words, warm, calm, grounded, no fear)",
     "whyFacts": [
       { "text": "string (plain language, 1 short sentence under 26 words)", "factIds": ["EXACT_FACT_ID_FROM_CHARTFACTS"] },
       { "text": "string (plain language, 1 short sentence under 26 words)", "factIds": ["EXACT_FACT_ID_FROM_CHARTFACTS"] }
     ],
     "chips": ["<Rising chip>", "<Moon chip>", "<Life number chip>"]
   }
4. Every item in "whyFacts" MUST cite at least one exact fact ID present in "chartFacts" (for example: "PL_RAHU_HOUSE", "PL_SATURN_HOUSE", "PL_MOON_SIGN", "ASC_SIGN", "DASHA_CURRENT_AD").
5. If a fact has confidence "low" (approximate/unknown birth time), do NOT make strong house-specific claims; prefer high-confidence Moon, planet-sign, or current chapter facts.
6. NEVER name any astrology system or technical jargon in user-facing text. Forbidden words: Vedic, Jyotish, Sidereal, Lahiri, Tropical, Western, Vimshottari, Parashari, Whole-sign, Nakshatra, Dasha, Mahadasha, Antardasha, Pratyantardasha, Sade Sati, Tara Bala, Chandrashtama, Kundli, Tarot.
7. TONE & SAFETY: Warm, calm, practical, dignified. Use probability words ("supportive", "needs care", "leans toward", "steady"). Never use "will", "guaranteed", "destined", or fear-based language. Never predict death, illness, accidents, pregnancy, baby gender, court outcomes, divorce, or financial/stock picks. Never suggest remedies, gemstones, or pujas.`;

export function buildPatternUserPrompt(params: {
  situation: SituationKey;
  situationLabel: string;
  contextPairs: {question: string; answer: string; chip: string}[];
  note: string;
  chips: [string, string, string];
  chartFacts: Record<string, ChartFact>;
  retryReason?: string;
}): string {
  // Select compact, high-signal chartFacts subset (all core natal, ascendant, house, dasha, transit, daily, numerology facts)
  const compactFacts: Record<
    string,
    {label: string; value: string | number | boolean | null; confidence: string; details?: unknown}
  > = {};

  for (const [id, fact] of Object.entries(params.chartFacts)) {
    if (
      id.startsWith('ASC_') ||
      id.endsWith('_SIGN') ||
      id.endsWith('_HOUSE') ||
      id.endsWith('_RETROGRADE') ||
      id.startsWith('MOON_') ||
      id.startsWith('DASHA_CURRENT_') ||
      id.startsWith('DASHA_NEXT_MD_1') ||
      id.startsWith('DASHA_NEXT_AD_1') ||
      id.startsWith('TRANSIT_') ||
      id.startsWith('SADE_SATI_') ||
      id === 'LIFE_PATH_NUMBER' ||
      id === 'META_TIME_CONFIDENCE'
    ) {
      compactFacts[id] = {
        label: fact.label,
        value: fact.value,
        confidence: fact.confidence,
        ...(fact.details ? {details: fact.details} : {}),
      };
    }
  }

  const lines: string[] = [
    `USER SITUATION: ${params.situationLabel} (${params.situation})`,
    `USER REAL-LIFE CONTEXT (overrides chart):`,
    ...params.contextPairs.map((p) => `- ${p.question} ${p.answer} (${p.chip})`),
  ];

  if (params.note.trim()) {
    lines.push(`- User note: ${params.note.trim()}`);
  }

  lines.push(
    ``,
    `EXACT CHIPS TO RETURN: ${JSON.stringify(params.chips)}`,
    ``,
    `VERIFIED CHART FACTS (cite ONLY exact keys from this JSON in whyFacts[].factIds):`,
    JSON.stringify(compactFacts, null, 2)
  );

  if (params.retryReason) {
    lines.push(
      ``,
      `PREVIOUS ATTEMPT FAILED VALIDATION: ${params.retryReason}`,
      `Fix this strictly. Keep headline <= 14 words, mention nothing outside chartFacts, cite only exact fact IDs from above, and never name astrology systems.`
    );
  }

  return lines.join('\n');
}
