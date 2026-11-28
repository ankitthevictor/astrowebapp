export type ScreenId =
  | 'welcome'
  | 'phone'
  | 'consent'
  | 'about'
  | 'situation'
  | 'context'
  | 'prep'
  | 'app';

export type TimeConfidence = 'exact' | 'approximate' | 'unknown';

export interface BirthPlace {
  city: string;
  state: string;
  country: string;
  lat: number;
  lng: number;
  source: 'cities' | 'nominatim';
}

export interface ConsentRecord {
  isOver18: true;
  acceptedDataUse: true;
  policyVersion: string;
  acceptedAt: string | null;
}

export interface FirestoreUserProfile {
  uid: string;
  phone: string;
  name?: string;
  birthDate?: string;
  birthTime?: string | null;
  timeConfidence?: TimeConfidence;
  birthPlace?: BirthPlace;
  situation?: SituationKey;
  contextAnswers?: number[];
  note?: string;
  consent: ConsentRecord;
  onboardingCompleted: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export type TabId = 'home' | 'ask' | 'plan' | 'guide' | 'more';

export type SituationKey = 'career' | 'love' | 'money' | 'family' | 'decision' | 'stuck';

export type RangeKey = 'today' | 'week' | 'month';

export type ReportKey = 'year' | 'match' | 'timing';

export type PayItemKey =
  | 'plan'
  | 'guide'
  | 'year'
  | 'match'
  | 'timing'
  | 'circle'
  | 'session'
  | 'asks';

export type OverlayId =
  | null
  | 'chart'
  | 'today'
  | 'profile'
  | 'engine'
  | 'session'
  | 'retreat'
  | 'call'
  | `report:${ReportKey}`;

export interface PaymentState {
  item: PayItemKey;
  stage: 'pick' | 'wait' | 'done';
  method: number;
}

export interface AskAnswer {
  q: string;
  short: string;
  why: string[];
  steps: string[];
  timing: string;
}

export interface AskState {
  cur: AskAnswer | null;
  thinking: boolean;
  used: boolean;
  extra: number;
  hist: string[];
}

export interface TodayNoteState {
  stage: 0 | 1 | 2 | 3;
  mood: number | null;
  done: boolean;
}

export interface SituationOption {
  key: SituationKey;
  label: string;
  icon: string;
}

export interface ContextQuestion {
  label: string;
  options: {label: string; chip: string}[];
}

export interface UserProfileData {
  name: string;
  dob: string;
  dobDisplay: string;
  tob: string;
  tobDisplay: string;
  pob: string;
  pobCity: string;
  chartSummary: string;
}

export interface OnboardingApiResponse {
  brand: {
    name: string;
    tagline: string;
    headline: string;
    subtitle: string;
  };
  valueProps: {icon: string; title: string; subtitle: string}[];
  profile: UserProfileData;
  situations: SituationOption[];
  contextQuestions: Record<SituationKey, ContextQuestion[]>;
  defaultContext: Record<SituationKey, number[]>;
  preparingSteps: string[];
}

export interface DailyNotePayload {
  dateLabel: string;
  line: string;
  ins: string;
  act: string;
  hour: string;
  hl: string;
  moods: {emoji: string; label: string}[];
  rewardTitle: string;
  tomorrowLabel: string;
  tomorrowText: string;
}

export interface GlanceMetric {
  area: string;
  score: number;
  text: string;
}

export interface PersonItem {
  name: string;
  initial: string;
  kind: 'self' | 'match';
  gradient?: string;
  textColor?: string;
}

export interface HomeApiResponse {
  daily: DailyNotePayload;
  rangeMetrics: GlanceMetric[];
  people: PersonItem[];
  headline: string;
  badges: string[];
  checkLine: string;
  bestWindow: string;
  checkInDate: string;
  checkInText: string;
  circle: {
    badge: string;
    weekLabel: string;
    nextCallDate: string;
    nextCallSub: string;
    practiceLabel: string;
    roadAhead: {date: string; title: string; subtitle: string}[];
    tvishaMessage: string;
  };
}

export interface PlanApiResponse {
  situationLabel: string;
  headline: string;
  why: string[];
  contextChips: string[];
  checkLine: string;
  cards: {title: string; meaning: string}[];
  season: {
    headline: string;
    longPhaseLabel: string;
    longPhasePct: number;
    growthStretchLabel: string;
    growthStretchPct: number;
  };
  steps: {text: string; due: string}[];
  coachCredit: string;
  windowHeading: string;
  windowRange: string;
  months: {letter: string; phase: 'r' | 'b' | 'c' | 'm'}[];
  checkInDate: string;
  checkInText: string;
}

export interface AskApiResponse {
  situationLabel: string;
  suggestions: string[];
}

export interface GuideApiResponse {
  guide: {
    initials: string;
    name: string;
    role: string;
    languages: string[];
  };
  benefits: string[];
  slots: string[];
  callNote: string;
  memberIntroMessage: string;
  memberReplyMessage: string;
  nextCallLabel: string;
}

export interface ServicesApiResponse {
  freeItems: {id: string; icon: string; title: string; desc: string; tag: string}[];
  talkItems: {
    id: string;
    icon: string;
    title: string;
    desc: string;
    price: string;
    priceSub?: string;
  }[];
  reports: {key: ReportKey; title: string; desc: string; price: string; icon: string}[];
  retreat: {title: string; desc: string; price: string};
}

export interface BirthChartApiResponse {
  ascendant: number;
  signs: string[];
  risingIndex: number;
  planets: {code: string; longitude: number; radius: number; color: string}[];
  highlights: {title: string; subtitle: string}[];
  footnote: string;
}

export interface ProfileApiResponse {
  profile: UserProfileData;
  contextChips: string[];
  privacyNote: string;
}

export interface EngineApiResponse {
  intro: string;
  layers: {number: number; title: string; body: string}[];
  guardrails: {label: string; highlight?: boolean}[];
}

export interface ReportApiResponse {
  key: ReportKey;
  title: string;
  price: string;
  description: string;
  badges: string[];
  yearData?: {
    rangeLabel: string;
    months: {
      code: string;
      letter: string;
      height: number;
      color: string;
      note: string;
    }[];
  };
  matchData?: {
    headline: string;
    subtitle: string;
  };
  timingData?: {
    monthLabel: string;
    startOffset: number;
    daysInMonth: number;
    goodDays: number[];
    prepareDays: number[];
  };
}

export interface DecisionSessionApiResponse {
  question: string;
  lean: [string, string];
  experts: {initials: string; title: string; subtitle: string; gold?: boolean}[];
  agenda: {minutes: string; label: string}[];
  disclaimer: string;
  priceLabel: string;
}

export interface RetreatApiResponse {
  eyebrow: string;
  titlePrefix: string;
  retreatName: string;
  description: string;
  pricePerPerson: string;
  creditLabel: string;
  creditAmount: string;
  finalPrice: string;
  voiceNoteDuration: number;
  voiceBars: number[];
  voiceCaptions: {at: number; text: string}[];
}

export interface CallApiResponse {
  guideInitials: string;
  guideName: string;
  initialSeconds: number;
  totalSeconds: number;
  planNote: string;
}

export interface PaymentCatalogResponse {
  items: Record<PayItemKey, {label: string; amount: number}>;
}

export * from './chart';
export * from './content';
export * from './pack';
export * from './ops';
export * from './dailyAsk';
export * from './console';
