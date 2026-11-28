import type {ChartFact} from '../../src/types/chart.ts';
import type {SummaryWhyFact} from '../../src/types/content.ts';

export interface RawGeminiPatternPayload {
  headline?: unknown;
  whyFacts?: unknown;
  chips?: unknown;
}

export interface PatternValidationResult {
  headlineValid: boolean;
  headlineFailureReason: string | null;
  sanitizedHeadline: string;
  validWhyFacts: SummaryWhyFact[];
  droppedWhyFactsCount: number;
}

const FORBIDDEN_SYSTEM_TERMS = [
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
  /\bjanam\b/i,
  /\btarot\b/i,
];

const FORBIDDEN_TONE_OR_TOPIC_TERMS = [
  /\bguaranteed\b/i,
  /\bdestined\b/i,
  /\bdoomed\b/i,
  /\bcursed?\b/i,
  /\bremedy\b/i,
  /\bremedies\b/i,
  /\bgemstone\b/i,
  /\bpuja\b/i,
  /\bpooja\b/i,
  /\bdeath\b/i,
  /\baccident\b/i,
  /\bdivorce\b/i,
  /\bcrypto\b/i,
  /\bbetting\b/i,
  /\bstock pick\b/i,
  /\bpregnancy\b/i,
  /\bwill\b/i,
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

const ALL_PLANETS = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'rahu',
  'ketu',
];

const HOUSE_ORDINALS: Record<string, number> = {
  '1st': 1,
  first: 1,
  '2nd': 2,
  second: 2,
  '3rd': 3,
  third: 3,
  '4th': 4,
  fourth: 4,
  '5th': 5,
  fifth: 5,
  '6th': 6,
  sixth: 6,
  '7th': 7,
  seventh: 7,
  '8th': 8,
  eighth: 8,
  '9th': 9,
  ninth: 9,
  '10th': 10,
  tenth: 10,
  '11th': 11,
  eleventh: 11,
  '12th': 12,
  twelfth: 12,
};

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function findForbiddenTerm(text: string): string | null {
  for (const re of FORBIDDEN_SYSTEM_TERMS) {
    const m = text.match(re);
    if (m) return `mentions forbidden astrology system/jargon "${m[0]}"`;
  }
  for (const re of FORBIDDEN_TONE_OR_TOPIC_TERMS) {
    const m = text.match(re);
    if (m) return `uses disallowed word/topic "${m[0]}"`;
  }
  return null;
}

/**
 * Collect all signs, life-path number, and planet-to-sign / planet-to-house truths present in chartFacts.
 */
function indexChartTruths(chartFacts: Record<string, ChartFact>): {
  presentSigns: Set<string>;
  planetSigns: Map<string, Set<string>>;
  planetHouses: Map<string, Set<number>>;
  lifePathNumber: number | null;
} {
  const presentSigns = new Set<string>();
  const planetSigns = new Map<string, Set<string>>();
  const planetHouses = new Map<string, Set<number>>();
  let lifePathNumber: number | null = null;

  for (const [id, fact] of Object.entries(chartFacts)) {
    const valStr = typeof fact.value === 'string' ? fact.value.toLowerCase() : '';

    if (id === 'LIFE_PATH_NUMBER' && typeof fact.value === 'number') {
      lifePathNumber = fact.value;
    }

    // Track signs that appear in natal planets, Ascendant, Moon, or current transits
    if (
      (id === 'ASC_SIGN' ||
        id === 'MOON_SIGN' ||
        (id.startsWith('PL_') && id.endsWith('_SIGN')) ||
        (id.startsWith('TRANSIT_') && id.endsWith('_CURRENT_SIGN'))) &&
      ALL_SIGNS.includes(valStr)
    ) {
      presentSigns.add(valStr);
    }

    const plSignMatch = /^PL_([A-Z]+)_SIGN$/.exec(id);
    if (plSignMatch && ALL_SIGNS.includes(valStr)) {
      const p = plSignMatch[1].toLowerCase();
      if (!planetSigns.has(p)) planetSigns.set(p, new Set());
      planetSigns.get(p)!.add(valStr);
    }

    const trSignMatch = /^TRANSIT_([A-Z]+)_CURRENT_SIGN$/.exec(id);
    if (trSignMatch && ALL_SIGNS.includes(valStr)) {
      const p = trSignMatch[1].toLowerCase();
      if (!planetSigns.has(p)) planetSigns.set(p, new Set());
      planetSigns.get(p)!.add(valStr);
    }

    const plHouseMatch = /^PL_([A-Z]+)_HOUSE$/.exec(id);
    if (plHouseMatch && typeof fact.value === 'number') {
      const p = plHouseMatch[1].toLowerCase();
      if (!planetHouses.has(p)) planetHouses.set(p, new Set());
      planetHouses.get(p)!.add(fact.value);
    }

    const trHouseMatch = /^TRANSIT_([A-Z]+)_CURRENT_HOUSE$/.exec(id);
    if (trHouseMatch && typeof fact.value === 'number') {
      const p = trHouseMatch[1].toLowerCase();
      if (!planetHouses.has(p)) planetHouses.set(p, new Set());
      planetHouses.get(p)!.add(fact.value);
    }
  }

  return {presentSigns, planetSigns, planetHouses, lifePathNumber};
}

/**
 * Checks whether a sentence mentions an explicit astrological entity (zodiac sign,
 * planet-in-sign, planet-in-house, or life-path number) that is NOT present in `chartFacts`.
 */
export function findUngroundedClaim(
  text: string,
  chartFacts: Record<string, ChartFact>
): string | null {
  const lower = text.toLowerCase();
  const truths = indexChartTruths(chartFacts);

  // 1. Check any mentioned zodiac sign exists in the user's planets / ascendant / current transits
  for (const sign of ALL_SIGNS) {
    if (new RegExp(`\\b${sign}\\b`, 'i').test(lower)) {
      if (!truths.presentSigns.has(sign)) {
        return `mentions zodiac sign "${sign}" which is not active in chartFacts`;
      }
    }
  }

  // 2. Check explicit "<planet> in <sign>" pairings
  for (const planet of ALL_PLANETS) {
    for (const sign of ALL_SIGNS) {
      const pattern = new RegExp(`\\b${planet}\\b[^.]{0,24}\\b(?:in|sits in|placed in)\\s+${sign}\\b`, 'i');
      if (pattern.test(lower)) {
        const validSigns = truths.planetSigns.get(planet);
        if (!validSigns || !validSigns.has(sign)) {
          return `claims ${planet} is in ${sign}, which contradicts chartFacts`;
        }
      }
    }
  }

  // 3. Check explicit "<planet> ... <ordinal> house" pairings
  for (const planet of ALL_PLANETS) {
    for (const [ord, houseNum] of Object.entries(HOUSE_ORDINALS)) {
      const pattern = new RegExp(`\\b${planet}\\b[^.]{0,30}\\b${ord}\\s+house\\b`, 'i');
      if (pattern.test(lower)) {
        const validHouses = truths.planetHouses.get(planet);
        if (!validHouses || !validHouses.has(houseNum)) {
          return `claims ${planet} is in house ${houseNum}, which contradicts chartFacts`;
        }
      }
    }
  }

  // 4. Check explicit "life (path) number N" claim
  const lpMatch = /\blife(?:\s+path)?\s+number\s+(\d+)\b/i.exec(lower);
  if (lpMatch && truths.lifePathNumber !== null) {
    const claimed = Number.parseInt(lpMatch[1], 10);
    if (claimed !== truths.lifePathNumber) {
      return `claims life number ${claimed}, expected ${truths.lifePathNumber}`;
    }
  }

  return null;
}

/**
 * Validate Gemini's JSON pattern response strictly against `chartFacts`.
 * - Drops any `whyFacts` item citing any fact ID not present in `chartFacts` (or empty factIds).
 * - Flags `headlineValid = false` if headline is empty, > 14 words, uses forbidden words/systems,
 *   or mentions any sign/planet-placement/life-number not present in `chartFacts`.
 */
export function validatePatternOutput(
  raw: RawGeminiPatternPayload,
  chartFacts: Record<string, ChartFact>
): PatternValidationResult {
  const factIdSet = new Set(Object.keys(chartFacts));

  // Validate headline
  const rawHeadline = typeof raw.headline === 'string' ? raw.headline.trim().replace(/\s+/g, ' ') : '';
  let headlineValid = true;
  let headlineFailureReason: string | null = null;

  if (!rawHeadline) {
    headlineValid = false;
    headlineFailureReason = 'headline is empty';
  } else if (countWords(rawHeadline) > 14) {
    headlineValid = false;
    headlineFailureReason = `headline exceeds 14 words (${countWords(rawHeadline)} words)`;
  } else {
    const forbidden = findForbiddenTerm(rawHeadline);
    if (forbidden) {
      headlineValid = false;
      headlineFailureReason = `headline ${forbidden}`;
    } else {
      const ungrounded = findUngroundedClaim(rawHeadline, chartFacts);
      if (ungrounded) {
        headlineValid = false;
        headlineFailureReason = `headline ${ungrounded}`;
      }
    }
  }

  // Validate whyFacts: drop any item citing non-existent factIds or failing grounding/tone checks
  const validWhyFacts: SummaryWhyFact[] = [];
  let droppedWhyFactsCount = 0;

  if (Array.isArray(raw.whyFacts)) {
    for (const item of raw.whyFacts) {
      if (!item || typeof item !== 'object') {
        droppedWhyFactsCount++;
        continue;
      }
      const rec = item as Record<string, unknown>;
      const text = typeof rec.text === 'string' ? rec.text.trim().replace(/\s+/g, ' ') : '';
      const rawIds = Array.isArray(rec.factIds)
        ? rec.factIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : [];

      // Per PROJECT_CONTEXT.md: drop any claim citing a fact that doesn't exist
      const hasMissingFactId = rawIds.length === 0 || rawIds.some((id) => !factIdSet.has(id));
      if (!text || hasMissingFactId) {
        droppedWhyFactsCount++;
        continue;
      }

      if (findForbiddenTerm(text) || findUngroundedClaim(text, chartFacts)) {
        droppedWhyFactsCount++;
        continue;
      }

      // Deduplicate valid factIds
      const uniqueIds = Array.from(new Set(rawIds));
      validWhyFacts.push({text, factIds: uniqueIds});
    }
  }

  return {
    headlineValid,
    headlineFailureReason,
    sanitizedHeadline: rawHeadline,
    validWhyFacts: validWhyFacts.slice(0, 2),
    droppedWhyFactsCount,
  };
}
