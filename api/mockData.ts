import {BRAND_NAME} from '../config/brand.ts';
import type {
  AskAnswer,
  BirthChartApiResponse,
  CallApiResponse,
  ContextQuestion,
  DailyNotePayload,
  DecisionSessionApiResponse,
  EngineApiResponse,
  GlanceMetric,
  GuideApiResponse,
  HomeApiResponse,
  OnboardingApiResponse,
  PayItemKey,
  PlanApiResponse,
  ProfileApiResponse,
  RangeKey,
  ReportApiResponse,
  ReportKey,
  RetreatApiResponse,
  ServicesApiResponse,
  SituationKey,
  UserProfileData,
} from '../src/types/divtara.ts';

export const SAMPLE_PROFILE: UserProfileData = {
  name: 'Ananya',
  dob: '1994-03-14',
  dobDisplay: '14 Mar 1994',
  tob: '06:20',
  tobDisplay: '6:20 AM',
  pob: 'Bengaluru, Karnataka',
  pobCity: 'Bengaluru',
  chartSummary: 'Calculated for 14 Mar 1994, 6:20 AM, Bengaluru (Lahiri, whole sign).',
};

interface SituationConfig {
  label: string;
  icon: string;
  head: string;
  why: string[];
  cards: [string, string][];
  plan: [string, string][];
  win: string;
  q: string;
  note: string;
  lean: [string, string];
  coach: string;
  pract: string;
}

export const SITUATIONS: Record<SituationKey, SituationConfig> = {
  career: {
    label: 'Career',
    icon: 'briefcase',
    head: 'You build quietly, then outgrow the room.',
    why: [
      'Rahu sits in your career house: pull towards new kinds of work',
      'Saturn is with your rising sign: you earn trust slowly and carry responsibility early',
    ],
    cards: [
      ['Eight of Cups', 'Ready to leave something behind'],
      ['Four of Pentacles', 'Security is holding you in place'],
      ['Ace of Wands', 'A fresh start is on offer'],
    ],
    plan: [
      ['Talk to two people in each role you are curious about', 'By 8 Dec'],
      ['Build one small proof of the new skill', 'Dec to Jan'],
      ['Name the one question to answer', 'By 15 Feb'],
    ],
    win: 'Best stretch to commit to a move',
    q: 'Accept the startup offer, or stay and ask for the lead role?',
    note: 'Ask the startup for a 30-day paid trial project before you decide.',
    lean: ['Security', 'Growth'],
    coach: 'career coach',
    pract: 'Six conversations in roles you are curious about',
  },
  love: {
    label: 'Relationships',
    icon: 'heart',
    head: 'You love loyally, and need to be met as an equal.',
    why: [
      'The ruler of your partnership house sits with Saturn: you take commitment seriously',
      'Venus is beside your Moon: you value warmth and calm',
    ],
    cards: [
      ['Two of Cups', 'Real connection is possible'],
      ['Five of Swords', 'An old argument still stings'],
      ['The Star', 'Hope returns when you are honest'],
    ],
    plan: [
      ['Write the three things you will not compromise on', 'By 8 Dec'],
      ['Have one honest, unhurried conversation', 'By 20 Jan'],
      ['Give it until mid-April before deciding', 'Window'],
    ],
    win: 'Best stretch to talk about the next step',
    q: 'Take the next step with Rohan, or take more time?',
    note: 'Say the one thing you have been editing out of the conversation.',
    lean: ['Time', 'Commitment'],
    coach: 'relationship coach',
    pract: 'Six honest conversations, one at a time',
  },
  money: {
    label: 'Money',
    icon: 'coin',
    head: 'Your money follows your skill, not your luck.',
    why: [
      'Moon and Venus sit in your money house: steady, comfort-seeking',
      'Jupiter, your wealth ruler, is in your house of fortune',
    ],
    cards: [
      ['Nine of Pentacles', 'Self-made steadiness is yours'],
      ['Seven of Pentacles', 'Patience is part of the plan'],
      ['Ace of Pentacles', 'A solid new beginning'],
    ],
    plan: [
      ['Track every rupee in and out for 30 days', 'By 24 Dec'],
      ['Name the one skill that could earn more', 'By 15 Jan'],
      ['Pick one steady step and start it', 'By 15 Feb'],
    ],
    win: 'Best stretch to make a lasting change',
    q: 'Take the consulting offer, or stay salaried one more year?',
    note: 'List what the offer pays, what it costs you, and what it needs from you.',
    lean: ['Stability', 'Upside'],
    coach: 'money coach',
    pract: 'Thirty days of tracking, one small habit',
  },
  family: {
    label: 'Family',
    icon: 'house',
    head: 'You carry the family, and rarely ask to be carried.',
    why: [
      'Ketu sits in your home house: you can feel at home in more than one place',
      'Your Moon is in Pisces: you absorb the mood around you',
    ],
    cards: [
      ['Ten of Cups', 'Belonging matters to you most'],
      ['The Hierophant', 'Old expectations still weigh'],
      ['Three of Cups', 'Support is closer than you think'],
    ],
    plan: [
      ['Pick the one conversation you have been postponing', 'By 8 Dec'],
      ['Ask one person for help with something small', 'By 20 Dec'],
      ['Set one boundary on your time this month', 'By 31 Dec'],
    ],
    win: 'Best stretch for the bigger conversations',
    q: 'Move closer to family, or build the next chapter elsewhere?',
    note: 'Tell one family member what you need, in one sentence.',
    lean: ['Roots', 'Independence'],
    coach: 'family coach',
    pract: 'Six small conversations, kindly held',
  },
  decision: {
    label: 'A big decision',
    icon: 'fork',
    head: 'You decide best with proof in hand.',
    why: [
      'Jupiter sits in your house of purpose: you want choices that mean something',
      'Mercury is with your rising sign: you think things through',
    ],
    cards: [
      ['Two of Swords', 'You are avoiding a choice'],
      ['Seven of Cups', 'Many options, little clarity'],
      ['The Chariot', 'Direction comes with commitment'],
    ],
    plan: [
      ['Write both paths in one line each', 'By 4 Dec'],
      ['Talk to one person who took each path', 'By 8 Jan'],
      ['Set the date you will decide by', 'By 15 Feb'],
    ],
    win: 'Best stretch to decide',
    q: 'Which of the two paths fits the next three years?',
    note: 'Choose the date you will decide by and tell one person.',
    lean: ['Path A', 'Path B'],
    coach: 'decision coach',
    pract: 'Six conversations with people on each path',
  },
  stuck: {
    label: 'Feeling stuck',
    icon: 'pause',
    head: 'Heavy seasons are not verdicts. They ask for smaller steps.',
    why: [
      'Saturn is with your rising sign: a slow, heavy stretch',
      'Your Moon is in Pisces: you feel everything, and need rest',
    ],
    cards: [
      ['Four of Swords', 'Rest is part of the work'],
      ['The Hermit', 'Go inward before outward'],
      ['Ace of Cups', 'Feeling can begin again'],
    ],
    plan: [
      ['Finish one small thing this week', 'By 30 Nov'],
      ['Tell one person how you really are', 'By 8 Dec'],
      ['Plan one hour just for you', 'By 15 Dec'],
    ],
    win: 'When things start to lighten',
    q: 'Rebuild your routine, or change your setting entirely?',
    note: 'Keep step one. It is your strongest proof that you can move.',
    lean: ['Routine', 'Change'],
    coach: 'practice expert',
    pract: 'Six tiny steps, one at a time',
  },
};

export const CONTEXT_RAW: Record<SituationKey, [string, string[]][]> = {
  career: [
    ['Where are you now?', ['Employed', 'Between jobs', 'Self-employed', 'Student']],
    ['Experience', ['0–3 yrs', '4–8 yrs', '8+ yrs']],
    ['An offer in hand?', ['Yes|Offer in hand', 'No|No offer yet', 'Not yet|Offer not yet']],
  ],
  love: [
    ['Where are you now?', ['Single', 'Dating', 'Engaged', 'Married', 'Separated']],
    ['For how long?', ['Under 1 yr', '1–5 yrs', '5+ yrs', 'Not applicable|No partner now']],
    ['Is family on board?', ['Yes|Family on board', 'Partly|Family partly on board', 'Not yet|Family not yet on board']],
  ],
  money: [
    ['How do you earn?', ['Salary', 'Business', 'Freelance', 'Not earning|Not earning now']],
    ['Who depends on you?', ['Just me', 'Partner', 'Kids', 'Parents']],
    ['Biggest worry?', ['Savings', 'Debt', 'Income', 'A big purchase']],
  ],
  family: [
    ['Where do you live?', ['With family', 'With partner', 'Alone', 'Away from family']],
    ['Who is on your mind?', ['Parents', 'Partner', 'Kids', 'In-laws']],
    ['Main feeling?', ['Duty', 'Distance', 'Conflict', 'Guilt']],
  ],
  decision: [
    ['What kind of decision?', ['Job', 'Move city', 'Relationship', 'Money']],
    ['By when?', ['This month', 'This quarter', 'This year', 'No deadline']],
    ['Who else is affected?', ['Just me', 'Partner', 'Family']],
  ],
  stuck: [
    ['For how long?', ['Weeks', 'Months', 'A year or more']],
    ['Which area?', ['Work', 'Home', 'Both', 'Everything']],
    ['Support around you?', ['Plenty', 'Some', 'Little']],
  ],
};

export const DEFAULT_CONTEXT: Record<SituationKey, number[]> = {
  career: [0, 2, 0],
  love: [3, 1, 0],
  money: [0, 1, 2],
  family: [0, 0, 0],
  decision: [0, 1, 0],
  stuck: [1, 0, 1],
};

export const PAYMENT_ITEMS: Record<PayItemKey, {label: string; amount: number}> = {
  plan: {label: 'Clarity Pack', amount: 199},
  guide: {label: 'Call with Tvisha', amount: 499},
  year: {label: 'Year Map', amount: 999},
  match: {label: 'Two-chart Match', amount: 599},
  timing: {label: 'Timing Check', amount: 299},
  circle: {label: 'Guide Circle, first month', amount: 699},
  session: {label: 'Decision Session', amount: 2500},
  asks: {label: '5 more questions', amount: 99},
};

export const CALL_SLOTS = [
  'Today · 7:30 PM',
  'Tomorrow · 8:00 AM',
  'Sat · 11:00 AM',
  'Sun · 6:00 PM',
];

const DAILY_BY_SIT: Record<
  SituationKey,
  {line: string; ins: string; act: string; low: string; hour: string; hl: string}
> = {
  career: {
    line: 'Ask more than you announce.',
    ins: 'Today favours questions over answers. Ask one person how they got where they are, and listen for what you could borrow.',
    act: 'Message one person in a role you are curious about.',
    low: 'Write down one thing you did well this week. Keep it small.',
    hour: '4:10 – 5:30 PM',
    hl: 'a steady time for focused work',
  },
  love: {
    line: 'Say the small true thing.',
    ins: 'Today suits gentle honesty. A short, calm sentence will land better than a long explanation.',
    act: 'Tell someone close one thing you appreciate about them.',
    low: 'Take ten quiet minutes for yourself before any difficult talk.',
    hour: '6:40 – 8:00 PM',
    hl: 'a warm time for conversations',
  },
  money: {
    line: 'Small steps beat big moves.',
    ins: 'Today favours tidying over deciding. Look at what is coming in and going out, and change nothing yet.',
    act: 'Note down every rupee you spend today.',
    low: 'Check one account balance, then close the app. That is enough.',
    hour: '11:00 AM – 12:20 PM',
    hl: 'a clear-headed time for numbers',
  },
  family: {
    line: 'Ask for help with one small thing.',
    ins: 'Today favours softness at home. You do not need to carry everything. Let one person do one thing.',
    act: 'Ask one family member for help with something small.',
    low: 'Sit with a cup of tea and call one person you trust.',
    hour: '7:00 – 8:15 PM',
    hl: 'a calm time at home',
  },
  decision: {
    line: 'Gather proof, not opinions.',
    ins: 'Today favours information over deciding. Find one fact that would change your mind.',
    act: 'Write both options in one line each.',
    low: 'Postpone nothing, decide nothing. Just sleep on it tonight.',
    hour: '10:15 – 11:30 AM',
    hl: 'a good time to weigh options',
  },
  stuck: {
    line: 'One small thing is enough.',
    ins: 'Today is for the smallest possible step. Finishing one tiny thing is proof that you can move.',
    act: 'Finish one small task you have been putting off.',
    low: 'Drink water, step outside for five minutes, and call that a win.',
    hour: '9:00 – 10:00 AM',
    hl: 'a gentle time to begin',
  },
};

const RANGE_METRICS: Record<RangeKey, GlanceMetric[]> = {
  today: [
    {area: 'Career', score: 4, text: 'Ask, do not announce'},
    {area: 'Love', score: 3, text: 'Keep it light and kind'},
    {area: 'Money', score: 3, text: 'Track, do not decide'},
    {area: 'Energy', score: 2, text: 'Rest early tonight'},
  ],
  week: [
    {area: 'Career', score: 3, text: 'Good for planning, not deciding'},
    {area: 'Love', score: 4, text: 'A warm weekend for talks'},
    {area: 'Money', score: 3, text: 'Review before you spend'},
    {area: 'Energy', score: 3, text: 'Keep mornings slow'},
  ],
  month: [
    {area: 'Career', score: 4, text: 'Doors open after mid-month'},
    {area: 'Love', score: 3, text: 'Patience pays off'},
    {area: 'Money', score: 4, text: 'A steady month'},
    {area: 'Energy', score: 3, text: 'Plan one real break'},
  ],
};

export const ASK_QUESTIONS: Record<SituationKey, string[]> = {
  career: [
    'Should I take the offer?',
    'When should I make a move?',
    'Why do I feel stuck at work?',
  ],
  love: [
    'Is this the right person?',
    'When is a good time to talk?',
    'Why do I keep feeling unheard?',
  ],
  money: [
    'Should I take the risk?',
    'When will money feel steadier?',
    'Why does money slip away?',
  ],
  family: [
    'How do I set a boundary kindly?',
    'When is a good time to talk?',
    'Why do I feel so responsible?',
  ],
  decision: [
    'Which path should I take?',
    'When should I decide?',
    'Why can I not choose?',
  ],
  stuck: [
    'What is the first small step?',
    'When will this ease?',
    'Why do I feel so heavy?',
  ],
};

export function normalizeSituation(raw: unknown): SituationKey {
  if (typeof raw === 'string' && raw in SITUATIONS) {
    return raw as SituationKey;
  }
  return 'career';
}

export function normalizeRange(raw: unknown): RangeKey {
  if (raw === 'today' || raw === 'week' || raw === 'month') {
    return raw;
  }
  return 'today';
}

export function normalizeContext(sit: SituationKey, rawCtx: unknown): number[] {
  const defaults = DEFAULT_CONTEXT[sit];
  const questions = CONTEXT_RAW[sit];
  let parsed: number[] = defaults.slice();

  if (typeof rawCtx === 'string' && rawCtx.length > 0) {
    const parts = rawCtx.split(',').map((v) => Number.parseInt(v, 10));
    if (parts.length === questions.length && parts.every((n) => Number.isFinite(n))) {
      parsed = parts;
    }
  } else if (Array.isArray(rawCtx) && rawCtx.length === questions.length) {
    const parts = rawCtx.map((v) => Number(v));
    if (parts.every((n) => Number.isInteger(n))) {
      parsed = parts;
    }
  }

  return questions.map((q, idx) => {
    const max = q[1].length - 1;
    const val = parsed[idx] ?? defaults[idx];
    return Math.max(0, Math.min(max, val));
  });
}

function optionParts(sit: SituationKey, ctx: number[], qIndex: number): [string, string?] {
  const raw = CONTEXT_RAW[sit][qIndex][1][ctx[qIndex]] ?? CONTEXT_RAW[sit][qIndex][1][0];
  const parts = raw.split('|');
  return [parts[0], parts[1]];
}

export function getContextChips(sit: SituationKey, ctx: number[]): string[] {
  return CONTEXT_RAW[sit].map((_, i) => {
    const [label, chip] = optionParts(sit, ctx, i);
    return chip || label;
  });
}

function getStatus(sit: SituationKey, ctx: number[]): string {
  return optionParts(sit, ctx, 0)[0];
}

export function getHeadline(sit: SituationKey, ctx: number[]): string {
  const d = SITUATIONS[sit];
  const st = getStatus(sit, ctx);
  if (sit === 'love') {
    const map: Record<string, string> = {
      Married: 'You love loyally, and want to be met as an equal in your marriage.',
      Engaged: 'You are ready for a deeper yes, on your own timing.',
      Dating: 'You give your heart slowly, and keep it for those who stay.',
      Separated: 'You are rebuilding trust, starting with yourself.',
    };
    return map[st] || d.head;
  }
  if (sit === 'career') {
    const map: Record<string, string> = {
      'Between jobs': 'You build quietly. This pause is part of the pattern.',
      Student: 'You are early in a long build. Patience is the advantage.',
      'Self-employed': 'You build on your own terms, and outgrow your own limits.',
    };
    return map[st] || d.head;
  }
  return d.head;
}

export function getPlanSteps(sit: SituationKey, ctx: number[]): [string, string][] {
  const d = SITUATIONS[sit];
  const st = getStatus(sit, ctx);
  if (sit === 'love' && st === 'Married') {
    return [
      ['Name one thing you want more of in the marriage', 'By 8 Dec'],
      ['Plan one phone-free evening a week together', 'From this week'],
      ['Say aloud what you have been carrying alone', 'By 20 Jan'],
    ];
  }
  if (sit === 'love' && st === 'Engaged') {
    return [
      ['Talk through your three non-negotiables together', 'By 8 Dec'],
      ['Meet each other’s family with no agenda', 'By 20 Jan'],
      ['Choose the timeline together, not for others', 'By 15 Feb'],
    ];
  }
  if (sit === 'love' && st === 'Separated') {
    return [
      ['Write what you need to feel safe again', 'By 8 Dec'],
      ['Talk to one person who is not involved', 'By 20 Dec'],
      ['Decide what to protect, and what to release', 'By 15 Feb'],
    ];
  }
  if (sit === 'career' && st === 'Between jobs') {
    return [
      ['Set a weekly rhythm: 2 conversations, 3 applications', 'From this week'],
      ['Build one small proof of the new skill', 'Dec to Jan'],
      ['Name the one question to answer', 'By 15 Feb'],
    ];
  }
  return d.plan;
}

export function getDecisionQuestion(sit: SituationKey, ctx: number[]): string {
  const d = SITUATIONS[sit];
  if (sit === 'career' && optionParts(sit, ctx, 2)[0] !== 'Yes') {
    return 'Which of the two roles should you aim for first?';
  }
  if (sit === 'love' && getStatus(sit, ctx) === 'Married') {
    return 'Invest in closeness now, or wait until after April?';
  }
  if (sit === 'love' && getStatus(sit, ctx) === 'Engaged') {
    return 'Set the date now, or give it more time?';
  }
  return d.q;
}

export function getCheckLine(sit: SituationKey, ctx: number[]): string {
  const st = getStatus(sit, ctx);
  if (sit === 'love') {
    const map: Record<string, string> = {
      Married:
        'Charts like yours are often read as “delayed marriage”. You are married, so we read it as timing for deepening the marriage, not timing of the event.',
      Single:
        'Charts like yours are often read as “slow to commit”. We read it as a wish for certainty before saying yes.',
      Dating:
        'Charts like yours are often read as “slow to commit”. We read it as a wish to be sure before you say yes.',
      Engaged:
        'Charts like yours are often read as “delay”. You are engaged, so we read it as time to build the foundation before the date.',
      Separated:
        'Charts like yours are often read as “troubled partnership”. You are separated, so we read it as a period to rebuild your own footing first.',
    };
    return map[st] || '';
  }
  if (sit === 'career') {
    const offerText = optionParts(sit, ctx, 2)[0] === 'Yes' ? ', with an offer in hand,' : ',';
    const map: Record<string, string> = {
      Employed: `Charts like yours are often read as a “career block”. You are employed${offerText} so we read it as a choice point, not a block.`,
      'Between jobs':
        'Charts like yours are often read as a “career block”. You are between jobs, so we read it as a pause to choose direction.',
      'Self-employed':
        'Charts like yours are often read as a “career block”. You work for yourself, so we read it as a stretch to steady your income.',
      Student:
        'Charts like yours are often read as a “career block”. You are still studying, so we read it as early groundwork.',
    };
    return map[st] || '';
  }
  if (sit === 'stuck') {
    return `You said this has lasted ${optionParts(sit, ctx, 0)[0].toLowerCase()}. We read it as a heavy season asking for smaller steps, not a verdict on you.`;
  }
  return 'Many readings make claims about your life. We start from the facts you gave us and read the chart around them.';
}

export function buildDailyPayload(
  sit: SituationKey,
  ctx: number[],
  mood: number | null
): DailyNotePayload {
  const d = DAILY_BY_SIT[sit];
  const firstChip = getContextChips(sit, ctx)[0].toLowerCase();
  const act = mood === 0 ? d.low : mood === 2 ? `${d.act} Then do one more.` : d.act;
  return {
    dateLabel: 'Wed 25 Nov',
    line: d.line,
    ins: `You told us you are ${firstChip}. ${d.ins}`,
    act,
    hour: d.hour,
    hl: d.hl,
    moods: [
      {emoji: '😔', label: 'Heavy'},
      {emoji: '🙂', label: 'Okay'},
      {emoji: '😄', label: 'Good'},
    ],
    rewardTitle: 'Day 7: a free Timing Check',
    tomorrowLabel: 'Tomorrow, 8:00 AM',
    tomorrowText:
      'Your next note will arrive on WhatsApp or as a notification, whichever you pick.',
  };
}

export function buildOnboardingResponse(): OnboardingApiResponse {
  const contextQuestions = {} as Record<SituationKey, ContextQuestion[]>;
  (Object.keys(CONTEXT_RAW) as SituationKey[]).forEach((key) => {
    contextQuestions[key] = CONTEXT_RAW[key].map(([label, opts]) => ({
      label,
      options: opts.map((o) => {
        const [optLabel, chip] = o.split('|');
        return {label: optLabel, chip: chip || optLabel};
      }),
    }));
  });

  return {
    brand: {
      name: BRAND_NAME,
      tagline: 'Guidance, not guesswork',
      headline: 'Clear guidance for your next step.',
      subtitle: 'Astrology, expert-designed plans and a real guide, in one place.',
    },
    valueProps: [
      {icon: 'user', title: 'Tell us about you', subtitle: 'Takes 2 minutes'},
      {
        icon: 'plan',
        title: 'Get a clear plan',
        subtitle: 'Practical steps and the best timing',
      },
      {icon: 'guide', title: 'Talk to a real guide', subtitle: 'Whenever you want to'},
    ],
    profile: SAMPLE_PROFILE,
    situations: (Object.keys(SITUATIONS) as SituationKey[]).map((key) => ({
      key,
      label: SITUATIONS[key].label,
      icon: SITUATIONS[key].icon,
    })),
    contextQuestions,
    defaultContext: DEFAULT_CONTEXT,
    preparingSteps: [
      'Reading your birth chart',
      'Matching it to your situation',
      'Writing your summary',
    ],
  };
}

export function buildHomeResponse(
  sit: SituationKey,
  ctx: number[],
  range: RangeKey,
  mood: number | null,
  userName?: string
): HomeApiResponse {
  const d = SITUATIONS[sit];
  const displayName = (userName || SAMPLE_PROFILE.name).trim() || SAMPLE_PROFILE.name;
  const initial = displayName.slice(0, 1).toUpperCase();

  return {
    daily: buildDailyPayload(sit, ctx, mood),
    rangeMetrics: RANGE_METRICS[range],
    people: [
      {name: 'You', initial, kind: 'self'},
      {
        name: 'Mom',
        initial: 'M',
        kind: 'match',
        gradient: 'linear-gradient(135deg,#CDD0EA,#9EA3D8)',
      },
      {
        name: 'Rohan',
        initial: 'R',
        kind: 'match',
        gradient: 'linear-gradient(135deg,#F2A93B,#E8863A)',
        textColor: '#fff',
      },
    ],
    headline: getHeadline(sit, ctx),
    badges: ['Aquarius rising', 'Pisces Moon', 'Life number 4'],
    checkLine: getCheckLine(sit, ctx),
    bestWindow: 'Mid-April to June 2027',
    checkInDate: 'Check-in on 23 Dec',
    checkInText: 'We will ask how step one went.',
    circle: {
      badge: 'Guide Circle',
      weekLabel: 'Week 2 with Tvisha',
      nextCallDate: 'Sun 6 Dec · 11:00 AM',
      nextCallSub: 'with Tvisha R. · 20 minutes',
      practiceLabel: d.pract,
      roadAhead: [
        {
          date: '13 Dec',
          title: 'A reflective stretch begins',
          subtitle: 'Gather information, talk to people',
        },
        {
          date: '25 Jan',
          title: 'A supportive stretch opens',
          subtitle: 'A good time to ask for help',
        },
        {
          date: '13 Apr',
          title: 'Your window begins',
          subtitle: 'The steadier stretch to decide',
        },
        {
          date: '28 Jun',
          title: 'A lighter pace for many',
          subtitle: 'Saturn leaves your Moon sign for a while',
        },
      ],
      tvishaMessage: `Hi ${displayName}, 13 Dec starts a reflective stretch. A good week to ask more questions. Want a 10-minute call before it?`,
    },
  };
}

export function buildPlanResponse(sit: SituationKey, ctx: number[]): PlanApiResponse {
  const d = SITUATIONS[sit];
  const steps = getPlanSteps(sit, ctx);
  const phases: ('r' | 'b' | 'c' | 'm')[] = [
    'r',
    'r',
    'b',
    'b',
    'c',
    'c',
    'c',
    'm',
    'm',
    'm',
    'b',
    'b',
  ];
  const letters = 'DJFMAMJJASON'.split('');

  return {
    situationLabel: d.label,
    headline: getHeadline(sit, ctx),
    why: d.why,
    contextChips: getContextChips(sit, ctx),
    checkLine: getCheckLine(sit, ctx),
    cards: d.cards.map(([title, meaning]) => ({title, meaning})),
    season: {
      headline: 'A long season that rewards skill and patience.',
      longPhaseLabel: 'Long phase, until 2035',
      longPhasePct: 56,
      growthStretchLabel: 'Current growth stretch, until Jul 2028',
      growthStretchPct: 39,
    },
    steps: steps.map(([text, due]) => ({text, due})),
    coachCredit: `From our ${d.coach} playbook, designed by our practice team. Your astrologer sets the timing.`,
    windowHeading: d.win,
    windowRange: 'Mid-April to June 2027',
    months: letters.map((letter, idx) => ({letter, phase: phases[idx]})),
    checkInDate: 'Check-in on 23 Dec',
    checkInText: 'We will ask how step one went.',
  };
}

export function buildAskAnswer(
  sit: SituationKey,
  ctx: number[],
  idx: number,
  question: string
): AskAnswer {
  const safeIdx = idx === 1 || idx === 2 ? idx : 0;
  const d = SITUATIONS[sit];
  const steps = getPlanSteps(sit, ctx);
  const facts = getContextChips(sit, ctx).slice(0, 2).join(', ').toLowerCase();

  const shorts = [
    'Prepare first, decide later. You are closer than it feels, but not ready to commit today.',
    'Your steadier stretch begins mid-April and runs to June 2027. Use the months before to build proof.',
    'This reads as a heavy season, not a verdict on you. It asks for smaller steps and more rest.',
  ];
  const whys = [
    [`You told us: ${facts}.`, `Your chart: ${d.why[0].toLowerCase()}.`],
    [
      `You told us: ${facts}.`,
      'Your chart: Jupiter turns direct on 13 Apr 2027, opening a steadier stretch.',
    ],
    [`You told us: ${facts}.`, `Your chart: ${d.why[1].toLowerCase()}.`],
  ];

  return {
    q: question,
    short: shorts[safeIdx],
    why: whys[safeIdx],
    steps: [steps[0][0], steps[1][0]],
    timing: safeIdx === 1 ? 'Mid-April to June 2027' : 'Check in again on 23 Dec',
  };
}

export function buildGuideResponse(sit: SituationKey, userName?: string): GuideApiResponse {
  const displayName = (userName || SAMPLE_PROFILE.name).trim() || SAMPLE_PROFILE.name;
  return {
    guide: {
      initials: 'TR',
      name: 'Tvisha R.',
      role: 'Vedic astrologer · 12 years',
      languages: ['Hindi', 'English', 'Marathi'],
    },
    benefits: [
      'A real person who has read your plan',
      '20 minutes, one clear next step in writing',
      'Fixed price, no meter running',
    ],
    slots: CALL_SLOTS,
    callNote: SITUATIONS[sit].note,
    memberIntroMessage: `Hi ${displayName}, 13 Dec starts a reflective stretch. A good week to ask more questions. Want a 10-minute call before it?`,
    memberReplyMessage: 'Lovely. Sunday, 11:00 AM. I will call you.',
    nextCallLabel: 'Sun 6 Dec · 11:00 AM · 20 minutes',
  };
}

export function buildServicesResponse(): ServicesApiResponse {
  return {
    freeItems: [
      {
        id: 'daily',
        icon: 'flame',
        title: 'Daily note',
        desc: 'A new one every morning',
        tag: 'Free',
      },
      {
        id: 'chart',
        icon: 'chart',
        title: 'Your birth chart',
        desc: 'Plain-language guide',
        tag: 'Free',
      },
      {
        id: 'streak',
        icon: 'bell',
        title: 'Streak reward',
        desc: 'Day 7: a free Timing Check',
        tag: 'streak',
      },
    ],
    talkItems: [
      {
        id: 'guide',
        icon: 'guide',
        title: 'Call with a guide',
        desc: '20 minutes, voice call',
        price: '₹499',
      },
      {
        id: 'circle',
        icon: 'people',
        title: 'Guide Circle',
        desc: 'Your own guide, every month',
        price: '₹699',
        priceSub: 'per month',
      },
      {
        id: 'session',
        icon: 'scale',
        title: 'Decision Session',
        desc: 'One hour, two experts',
        price: '₹2,500',
      },
    ],
    reports: [
      {
        key: 'year',
        title: 'Year Map',
        desc: 'Your next twelve months, month by month',
        price: '₹999',
        icon: 'cal',
      },
      {
        key: 'match',
        title: 'Two-chart Match',
        desc: 'How two charts work together',
        price: '₹599',
        icon: 'people',
      },
      {
        key: 'timing',
        title: 'Timing Check',
        desc: 'Is this a good week for this decision?',
        price: '₹299',
        icon: 'bell',
      },
    ],
    retreat: {
      title: 'Antaramani retreats',
      desc: 'A few days away, with a plan to leave with',
      price: 'from ₹25,000',
    },
  };
}

export function buildBirthChartResponse(): BirthChartApiResponse {
  return {
    ascendant: 326,
    signs: ['Ar', 'Ta', 'Ge', 'Cn', 'Le', 'Vi', 'Li', 'Sc', 'Sg', 'Cp', 'Aq', 'Pi'],
    risingIndex: 10,
    planets: [
      {code: 'Su', longitude: 329.4, radius: 100, color: '#FFD27A'},
      {code: 'Mo', longitude: 348.6, radius: 100, color: '#FBF5E6'},
      {code: 'Ma', longitude: 311.4, radius: 100, color: '#F4A08A'},
      {code: 'Me', longitude: 302.4, radius: 100, color: '#9ED8C0'},
      {code: 'Ju', longitude: 200.6, radius: 100, color: '#F2A93B'},
      {code: 'Ve', longitude: 343, radius: 80, color: '#F4C9B8'},
      {code: 'Sa', longitude: 311.5, radius: 78, color: '#A9ACE6'},
      {code: 'Ra', longitude: 213.5, radius: 100, color: '#C9B5FF'},
      {code: 'Ke', longitude: 33.5, radius: 100, color: '#C9B5FF'},
    ],
    highlights: [
      {title: 'Rising: Aquarius', subtitle: 'How you come across to others'},
      {title: 'Moon: Pisces', subtitle: 'How you feel and what you need'},
      {title: 'Life number: 4', subtitle: 'Your steady, builder rhythm'},
    ],
    footnote: SAMPLE_PROFILE.chartSummary,
  };
}

export function buildProfileResponse(sit: SituationKey, ctx: number[]): ProfileApiResponse {
  return {
    profile: SAMPLE_PROFILE,
    contextChips: getContextChips(sit, ctx),
    privacyNote: 'Your birth details stay private. You can delete them any time.',
  };
}

export function buildEngineResponse(): EngineApiResponse {
  return {
    intro: 'Three layers. Your facts come first.',
    layers: [
      {
        number: 1,
        title: 'What you tell us',
        body: 'Your life right now: status, work, family, what you have already tried. Asked at the start and at every check-in.',
      },
      {
        number: 2,
        title: 'Our practice playbooks',
        body: 'Step-by-step plans for each situation and stage, designed by credentialed coaches and counsellors on our team. Not by astrologers.',
      },
      {
        number: 3,
        title: 'Astrology sets the timing',
        body: 'Your chart decides when, and how to frame it. Your guide delivers it, checks it fits, and adjusts.',
      },
    ],
    guardrails: [
      {label: 'Your facts override the chart', highlight: true},
      {label: 'A human reviews every plan'},
      {label: 'No predictions of health, death or results'},
      {label: 'You can always say “not quite”'},
    ],
  };
}

export function buildReportResponse(key: ReportKey): ReportApiResponse {
  if (key === 'year') {
    const colors = [
      '#CDD0EA',
      '#CDD0EA',
      '#F4C9B8',
      '#F4C9B8',
      '#F2A93B',
      '#F2A93B',
      '#F2A93B',
      '#1C1F4D',
      '#1C1F4D',
      '#1C1F4D',
      '#F4C9B8',
      '#F4C9B8',
    ];
    const heights = [32, 38, 48, 54, 70, 84, 96, 76, 66, 60, 54, 50];
    const codes = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
    const letters = 'DJFMAMJJASON'.split('');
    const notes = [
      'Reflect: ask, listen, gather.',
      'Reflect: finish one small proof.',
      'Build: name your one question.',
      'Build: shortlist and prepare.',
      'Commit: the steadier stretch begins.',
      'Commit: decide with proof in hand.',
      'Commit: act, then settle in.',
      'Move: find the new rhythm.',
      'Move: learn fast.',
      'Move: steady the pace.',
      'Build: strengthen what you started.',
      'Build: review the year.',
    ];

    return {
      key: 'year',
      title: 'Year Map',
      price: '₹999',
      description: 'Your next twelve months, month by month.',
      badges: ['Reviewed by a guide', 'No call needed'],
      yearData: {
        rangeLabel: 'Dec 2026 to Nov 2027',
        months: codes.map((code, i) => ({
          code,
          letter: letters[i],
          height: heights[i],
          color: colors[i],
          note: notes[i],
        })),
      },
    };
  }

  if (key === 'match') {
    return {
      key: 'match',
      title: 'Two-chart Match',
      price: '₹599',
      description: 'How two charts work together. No score out of 36.',
      badges: ['Reviewed by a guide', 'No call needed'],
      matchData: {
        headline: 'Where you fit easily, where you will need to talk, and what to do about it.',
        subtitle: 'For a partner, a parent or a business partner.',
      },
    };
  }

  return {
    key: 'timing',
    title: 'Timing Check',
    price: '₹299',
    description: 'Is this a good week for this decision?',
    badges: ['Reviewed by a guide', 'No call needed'],
    timingData: {
      monthLabel: 'December 2026',
      startOffset: 1,
      daysInMonth: 31,
      goodDays: [9, 10, 11, 16, 17],
      prepareDays: [14, 15, 22],
    },
  };
}

export function buildDecisionSessionResponse(
  sit: SituationKey,
  ctx: number[]
): DecisionSessionApiResponse {
  const d = SITUATIONS[sit];
  const coachTitle = d.coach.charAt(0).toUpperCase() + d.coach.slice(1);
  return {
    question: getDecisionQuestion(sit, ctx),
    lean: d.lean,
    experts: [
      {initials: 'SA', title: 'Senior astrologer', subtitle: 'Reads your timing'},
      {initials: 'CC', title: coachTitle, subtitle: 'Tests the options', gold: true},
    ],
    agenda: [
      {minutes: '0–10', label: 'Your story and what matters most'},
      {minutes: '10–30', label: 'What your chart says about timing'},
      {minutes: '30–50', label: 'Both paths, side by side'},
      {minutes: '50–60', label: 'Your decision checklist'},
    ],
    disclaimer:
      'You get a written summary within 24 hours and a follow-up at 30 days. We compare paths. We do not predict outcomes.',
    priceLabel: '₹2,500',
  };
}

export function buildRetreatResponse(userName?: string): RetreatApiResponse {
  const displayName = (userName || SAMPLE_PROFILE.name).trim() || SAMPLE_PROFILE.name;
  const voiceBars = Array.from({length: 34}, (_, i) =>
    Math.round((6 + Math.abs(Math.sin(i * 1.7) + Math.sin(i * 0.6)) * 12) * 10) / 10
  );
  return {
    eyebrow: 'Antaramani · Your Inner Sanctuary',
    titlePrefix: 'A few days away',
    retreatName: 'Aarambh retreat',
    description:
      '2 nights, Western Ghats, twin sharing. Guided practice, time in nature, and a plan you leave with. Dates to be confirmed.',
    pricePerPerson: '₹25,000',
    creditLabel: 'Credit for your spend so far (max ₹2,500)',
    creditAmount: '− ₹2,500',
    finalPrice: '₹22,500',
    voiceNoteDuration: 14,
    voiceBars,
    voiceCaptions: [
      {at: 0, text: `Hi ${displayName}, it is Tvisha.`},
      {at: 3, text: 'I have been thinking about your April window.'},
      {
        at: 7,
        text: 'You are doing the steps. Before you commit, a few quiet days could help.',
      },
      {at: 11, text: 'No pressure. Only if it feels right.'},
    ],
  };
}

export function buildCallResponse(sit: SituationKey): CallApiResponse {
  return {
    guideInitials: 'TR',
    guideName: 'Tvisha R.',
    initialSeconds: 522,
    totalSeconds: 1200,
    planNote: SITUATIONS[sit].note,
  };
}
