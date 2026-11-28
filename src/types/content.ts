import type {RangeKey, SituationKey} from './divtara';
import type {WaTriggerKey} from './ops';

export type ContentStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE';

export type ContentCollectionName =
  | 'situations'
  | 'context_questions'
  | 'playbooks'
  | 'daily_notes'
  | 'ratings_rules'
  | 'tarot'
  | 'ask_chips'
  | 'fit_lines'
  | 'waTemplates';

export const CONTENT_COLLECTIONS: readonly ContentCollectionName[] = [
  'situations',
  'context_questions',
  'playbooks',
  'daily_notes',
  'ratings_rules',
  'tarot',
  'ask_chips',
  'fit_lines',
  'waTemplates',
] as const;

export interface BaseContentRow {
  id: string;
  status: ContentStatus;
  updatedAt?: string;
}

export interface SituationRow extends BaseContentRow {
  key: SituationKey;
  label: string;
  icon: string;
  headline_default: string;
  win: string;
  decision_question: string;
  call_note: string;
  lean_left: string;
  lean_right: string;
  coach_type: string;
  practice: string;
  sort_order: number;
}

export interface ContextQuestionOption {
  label: string;
  chip: string;
}

export interface ContextQuestionRow extends BaseContentRow {
  situation: SituationKey;
  question_index: number; // 0, 1, 2
  label: string;
  options: ContextQuestionOption[];
  default_option: number;
}

export interface PlaybookRow extends BaseContentRow {
  situation: SituationKey;
  stage: string;
  step_1: string;
  due_1: string;
  step_2: string;
  due_2: string;
  step_3: string;
  due_3: string;
  coach_type: string;
  practice: string;
}

export interface DailyNoteRow extends BaseContentRow {
  situation: SituationKey;
  line: string;
  insight: string;
  action: string;
  low_energy_action: string;
  good_hour_label: string;
  hour_window?: string;
}

export type RatingArea = 'career' | 'love' | 'money' | 'energy';

export interface RatingsRuleRow extends BaseContentRow {
  area: RatingArea;
  transit_condition: string;
  rating: number; // 1..5
  line: string;
  range?: RangeKey;
}

export type TarotArcana = 'major' | 'wands' | 'cups' | 'swords' | 'pentacles';

export interface TarotRow extends BaseContentRow {
  card: string;
  reflection: string;
  arcana?: TarotArcana;
  number?: number;
}

export interface AskChipRow extends BaseContentRow {
  situation: SituationKey;
  question: string;
  sort_order: number;
}

export interface FitLineRow extends BaseContentRow {
  situation: SituationKey;
  user_status: string; // matches the user's primary stage/status (e.g. "Employed", "Married")
  sub_status?: string; // optional qualifier (e.g. "Offer in hand")
  line: string;
}

export interface WaTemplateRow extends BaseContentRow {
  trigger: WaTriggerKey;
  label: string;
  body: string;
}

export type AnyContentRow =
  | SituationRow
  | ContextQuestionRow
  | PlaybookRow
  | DailyNoteRow
  | RatingsRuleRow
  | TarotRow
  | AskChipRow
  | FitLineRow
  | WaTemplateRow;

export interface ContentBundle {
  situations: SituationRow[];
  context_questions: ContextQuestionRow[];
  playbooks: PlaybookRow[];
  daily_notes: DailyNoteRow[];
  ratings_rules: RatingsRuleRow[];
  tarot: TarotRow[];
  ask_chips: AskChipRow[];
  fit_lines: FitLineRow[];
  waTemplates: WaTemplateRow[];
}

export interface SummaryWhyFact {
  text: string;
  factIds: string[];
}

export interface FreeSummaryRecord {
  uid: string;
  inputHash: string;
  situation: SituationKey;
  userStatus: string;
  contextChips: string[];
  headline: string;
  whyFacts: SummaryWhyFact[];
  chips: [string, string, string];
  fitLine: string;
  source: 'gemini' | 'fallback_default';
  regenerated: boolean;
  droppedWhyFactsCount: number;
  model: string;
  geminiWarning?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackSubmission {
  situation: SituationKey;
  userStatus: string;
  fit: 'yes' | 'no';
  comment: string;
  fitLine: string;
  summaryHeadline: string;
}

export interface FeedbackRecord extends FeedbackSubmission {
  id: string;
  uid: string;
  createdAt: string;
}
