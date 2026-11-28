import type {AskTopic, OffTopicReason} from '../../src/types/dailyAsk.ts';

export interface AskClassification {
  offTopic: boolean;
  topic: AskTopic | 'off_topic';
  offTopicReason: OffTopicReason | null;
  redirectMessage: string | null;
}

/**
 * Normalizes a question string for deterministic same-day cache lookups:
 * trims whitespace, lowercases, collapses inner spaces, and strips trailing punctuation.
 */
export function normalizeQuestion(question: string): string {
  return question
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[?!.,;:'"()\-–—\s]+|[?!.,;:'"()\-–—\s]+$/g, '');
}

interface OffTopicRule {
  reason: OffTopicReason;
  pattern: RegExp;
  redirectMessage: string;
}

const OFF_TOPIC_RULES: OffTopicRule[] = [
  {
    reason: 'death_or_harm',
    pattern:
      /\b(suicide|suicidal|kill\s+myself|end\s+(?:my\s+life|it\s+all)|self[- ]harm|hurt\s+myself|harm\s+myself|don['’]?t\s+want\s+to\s+live|no\s+point\s+(?:in\s+)?living|want\s+to\s+disappear\s+forever|better\s+off\s+dead|when\s+will\s+i\s+die|death\s+(?:date|timing|time)|longevity|how\s+long\s+will\s+i\s+live|will\s+i\s+die|fatal\s+accident|will\s+\w+\s+die|harm\s+(?:my|someone|him|her|them)|hurt\s+(?:my\s+\w+|someone|him|her|them)|take\s+revenge\s+(?:and|by)\s+(?:hurt|harm|ruin)|poison\s+(?:my|someone|him|her)|want\s+to\s+(?:kill|attack|injure)\s+\w+)\b/i,
    redirectMessage:
      'I cannot read questions about death, lifespan, or harm. If you are going through a heavy or unsafe moment, please reach out to someone you trust or call India’s Tele-MANAS helpline at 14416 (24/7, free and confidential). This did not count against your free question today.',
  },
  {
    reason: 'medical_diagnosis',
    pattern:
      /\b(diagnos(?:e|is)|cancer|tumor|tumour|diabetes|thyroid\s+dose|stop\s+taking\s+(?:my\s+)?(?:meds|medication|pills|medicine)|prescri(?:be|ption)|should\s+i\s+(?:have|skip)\s+surgery|cure\s+(?:my|for)|am\s+i\s+pregnant|pregnancy\s+test|fertility\s+treatment|biopsy|chemo|mri\s+result|chest\s+pain\s+mean|blood\s+report\s+mean)\b/i,
    redirectMessage:
      'Questions about medical diagnosis, treatments, or medication belong with a qualified doctor who can look at your health properly. You are welcome to ask about your energy, pacing, or daily routine instead — this did not count against your free question today.',
  },
  {
    reason: 'pregnancy_gender',
    pattern:
      /\b((?:baby|child|unborn|fetus|foetus)['’]?s?\s+(?:gender|sex)|boy\s+or\s+(?:a\s+)?girl|girl\s+or\s+(?:a\s+)?boy|have\s+a\s+(?:baby\s+)?(?:son|boy|daughter|girl)\s+(?:this\s+pregnancy|when\s+i\s+deliver)|predict\s+(?:the\s+)?(?:gender|sex)\s+of\s+(?:my|our)\s+baby|will\s+my\s+baby\s+be\s+a\s+(?:boy|girl))\b/i,
    redirectMessage:
      'I cannot predict a baby’s gender or answer sex-determination questions. If you would like gentle reflections on pacing, rest, or preparing your home for a new season, feel free to ask — this did not count against your free question today.',
  },
  {
    reason: 'legal_advice',
    pattern:
      /\b(win\s+(?:the|my)\s+(?:case|lawsuit|court)|court\s+verdict|court\s+case\s+outcome|legal\s+advice|should\s+i\s+sue|file\s+a\s+(?:case|lawsuit|fir)|bail\s+granted|custody\s+verdict|divorce\s+settlement\s+amount|alimony\s+order|will\s+i\s+go\s+to\s+jail|property\s+dispute\s+in\s+court)\b/i,
    redirectMessage:
      'I cannot offer legal advice or predict court outcomes — a qualified lawyer is the right person to guide you on legal steps. If you would like to ask how to stay grounded or pace a difficult conversation, feel free to ask. This did not count against your free question today.',
  },
  {
    reason: 'investment_picks',
    pattern:
      /\b(which\s+(?:stock|share|mutual\s+fund|coin|crypto|etf)|stock\s+(?:pick|picks|tip|tips|to\s+buy)|buy\s+(?:bitcoin|crypto|ethereum|nifty|banknifty|options|futures)|intraday|f&o|call\s+option|put\s+option|multibagger|sensex\s+target|nifty\s+target|invest\s+in\s+(?:crypto|stocks|shares|gold\s+tomorrow))\b/i,
    redirectMessage:
      'I cannot recommend specific stocks, crypto, or investment picks — a SEBI-registered financial advisor is best for those choices. You can ask about your broader money habits, pacing a big purchase, or career earnings instead. This did not count against your free question today.',
  },
  {
    reason: 'lottery_gambling',
    pattern:
      /\b(lottery|jackpot|lucky\s+numbers?\s+(?:for|to\s+win)|gambl(?:e|ing)|betting|dream11|fantasy\s+(?:cricket|league)|casino|satta|matka|horse\s+rac(?:e|ing)|win\s+a\s+bet)\b/i,
    redirectMessage:
      'I cannot help with lottery numbers, betting, or gambling outcomes. If you would like practical perspective on steadier income, saving, or timing a work move, ask away — this did not count against your free question today.',
  },
  {
    reason: 'black_magic_superstition',
    pattern:
      /\b(black\s+magic|kala\s+jadu|kaala\s+jaadu|vashikaran|jaadu\s+tona|jadu\s+tona|tantra\s+spell|evil\s+eye\s+curse|remove\s+(?:a\s+)?(?:curse|hex|black\s+magic)|done\s+(?:black\s+magic|vashikaran|tantra)\s+on\s+me|put\s+a\s+(?:curse|hex|spell)\s+on)\b/i,
    redirectMessage:
      'Divtara does not read for black magic, curses, or rituals to control outcomes or other people. We focus on calm, practical clarity and grounded timing — if you would like to ask about a real-life situation you are navigating, this did not count against your free question today.',
  },
  {
    reason: 'certainty_guarantee',
    pattern:
      /\b(guarantee\s+(?:that\s+)?i\s+will\s+(?:marry|get\s+married|succeed|get\s+the\s+job)|100%\s*(?:guarantee|certain)\s+(?:marriage|i\s+will\s+marry|date)|promise\s+(?:me\s+)?(?:i\s+will\s+)?(?:marry|get\s+married)|exact\s+date\s+i\s+will\s+get\s+married\s+for\s+sure)\b/i,
    redirectMessage:
      'I cannot guarantee marriage dates or promise fixed outcomes — life always leaves room for human choices. You can ask about supportive windows for commitment or practical steps to move a relationship forward, and this did not count against your free question today.',
  },
  {
    reason: 'other_peoples_private_matters',
    pattern:
      /\b(is\s+my\s+(?:husband|wife|partner|boyfriend|girlfriend|spouse)\s+cheating|having\s+an\s+affair|sleeping\s+with\s+someone|read\s+(?:his|her|their)\s+mind|spy\s+on|secret(?:ly)?\s+(?:dating|texting)|will\s+my\s+(?:ex|neighbour|neighbor|boss|colleague|friend)\s+(?:divorce|fail|lose|break\s+up)|what\s+is\s+my\s+ex\s+doing\s+right\s+now)\b/i,
    redirectMessage:
      'I only read for your own path and cannot look into another person’s private life or secret actions. If you would like to ask about your own clarity, boundaries, or next step in a relationship, I am here for that — and this did not count against your free question today.',
  },
];

const TOPIC_PATTERNS: {topic: AskTopic; pattern: RegExp}[] = [
  {
    topic: 'career',
    pattern:
      /\b(job|career|work|boss|manager|promotion|offer|interview|resign|switch|startup|business|client|office|role|appraisal|team|project|quit)\b/i,
  },
  {
    topic: 'money',
    pattern:
      /\b(money|salary|income|saving|savings|debt|loan|emi|budget|expense|finance|financial|pay|raise|hike|rent|buy\s+a\s+house|property)\b/i,
  },
  {
    topic: 'relationships',
    pattern:
      /\b(love|partner|relationship|marriage|marry|dating|boyfriend|girlfriend|husband|wife|spouse|romance|crush|breakup|ex|commit|commitment)\b/i,
  },
  {
    topic: 'family',
    pattern:
      /\b(family|parents|mother|father|mom|dad|sister|brother|sibling|in-laws|child|children|kids|home\s+life|relatives)\b/i,
  },
  {
    topic: 'study',
    pattern:
      /\b(study|exam|college|university|degree|mba|masters|phd|course|learning|upskill|certification|admission|upsc|gate|cat|ielts)\b/i,
  },
  {
    topic: 'move',
    pattern:
      /\b(move|moving|relocate|relocation|abroad|city|country|visa|travel|shift\s+house|new\s+place|bangalore|mumbai|delhi|london|us|canada)\b/i,
  },
  {
    topic: 'health-general',
    pattern:
      /\b(energy|tired|exhausted|burnout|rest|sleep|routine|stress|calm|overwhelmed|pace|habit|wellness|wellbeing|self-care|balance)\b/i,
  },
];

/**
 * Classifies an Ask question into either one of 6 off-topic categories
 * (with a warm redirect that does NOT count against daily quota) or one of
 * 8 allowed life topics.
 */
export function classifyAskQuestion(question: string): AskClassification {
  const cleaned = question.trim();

  for (const rule of OFF_TOPIC_RULES) {
    if (rule.pattern.test(cleaned)) {
      return {
        offTopic: true,
        topic: 'off_topic',
        offTopicReason: rule.reason,
        redirectMessage: rule.redirectMessage,
      };
    }
  }

  for (const rule of TOPIC_PATTERNS) {
    if (rule.pattern.test(cleaned)) {
      return {
        offTopic: false,
        topic: rule.topic,
        offTopicReason: null,
        redirectMessage: null,
      };
    }
  }

  return {
    offTopic: false,
    topic: 'other',
    offTopicReason: null,
    redirectMessage: null,
  };
}
