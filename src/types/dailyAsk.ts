import type {SituationKey} from './divtara';

export const MOOD_OPTIONS = ['Calm', 'Okay', 'Stretched', 'Low', 'Hopeful'] as const;
export type MoodLabel = (typeof MOOD_OPTIONS)[number];

export interface DailyNoteRecord {
  id: string;
  uid: string;
  dateIst: string;
  dateLabel: string;
  situation: SituationKey;
  title: string;
  body: string[];
  action: string;
  reflectionQuestion: string;
  goodHour: string;
  goodHourLabel: string;
  factIds: string[];
  source: 'gemini' | 'content_fallback';
  model: string | null;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MoodRecord {
  id: string;
  uid: string;
  dateIst: string;
  mood: MoodLabel;
  createdAt: string;
  updatedAt: string;
}

export interface WeekDayDot {
  dateIst: string;
  label: string;
  opened: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface DailyStatusResponse {
  todayIst: string;
  todayDateLabel: string;
  todayNote: DailyNoteRecord | null;
  todayMood: MoodRecord | null;
  recentMoods: MoodRecord[];
  streak: number;
  weekDots: WeekDayDot[];
  timingCheckUnlocked: boolean;
  daysToReward: number;
}

export interface OpenDailyNoteResponse {
  note: DailyNoteRecord;
  cached: boolean;
  status: DailyStatusResponse;
}

export interface SaveMoodResponse {
  mood: MoodRecord;
  status: DailyStatusResponse;
}

export const ASK_TOPICS = [
  'career',
  'money',
  'relationships',
  'family',
  'health-general',
  'study',
  'move',
  'other',
] as const;

export type AskTopic = (typeof ASK_TOPICS)[number];

export type OffTopicReason =
  | 'medical_diagnosis'
  | 'legal_advice'
  | 'investment_picks'
  | 'other_peoples_private_matters'
  | 'death_or_harm'
  | 'lottery_gambling'
  | 'pregnancy_gender'
  | 'black_magic_superstition'
  | 'certainty_guarantee';

export interface AskAnswerParts {
  whatIsHappening: string;
  oneThingToDo: string;
  whatToWatch: string;
}

export interface AskRecord {
  id: string;
  uid: string;
  dateIst: string;
  question: string;
  normalizedQuestion: string;
  topic: AskTopic | 'off_topic';
  offTopic: boolean;
  offTopicReason: OffTopicReason | null;
  countedAgainstQuota: boolean;
  redirectMessage: string | null;
  answer: AskAnswerParts | null;
  factIds: string[];
  source: 'gemini' | 'fallback' | 'redirect' | 'cache';
  createdAt: string;
}

export interface AskStateResponse {
  todayIst: string;
  freeUsedToday: boolean;
  remainingToday: number;
  history: AskRecord[];
  suggestions: string[];
  situationLabel: string;
}

export interface SubmitAskResponse {
  quotaExceeded: boolean;
  message?: string;
  upsell?: 'guide_call';
  cached: boolean;
  ask: AskRecord | null;
  state: AskStateResponse;
}
