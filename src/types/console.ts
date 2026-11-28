import type {AskRecord, MoodRecord} from './dailyAsk';
import type {SituationKey} from './divtara';
import type {CallRequestRecord, WaQueueItem} from './ops';
import type {ClarityPackRecord, ClarityProductKey, OrderRecord, SafetyCategory} from './pack';

export interface ConsoleCounts {
  inReviewPacks: number;
  callsNeedingScheduling: number;
  pendingWhatsapp: number;
}

export interface GuideNoteRecord {
  uid: string;
  note: string;
  updatedBy: string;
  updatedAt: string;
}

export interface RefundRequestRecord {
  id: string;
  uid: string;
  orderId: string | null;
  reason: string;
  status: 'requested';
  recordedBy: string;
  createdAt: string;
}

export interface ClientListItem {
  uid: string;
  name: string;
  phone: string;
  city: string;
  situation: SituationKey | null;
  situationLabel: string;
  onboardingCompleted: boolean;
  consentDate: string | null;
  packsCount: number;
  latestPackStatus: string | null;
  callsCount: number;
  streak: number;
  lastActiveAt: string | null;
}

export interface ClientPackSummary {
  pack: ClarityPackRecord;
  completedSteps: number;
  totalSteps: number;
  completionPct: number;
}

export interface ClientDetailResponse {
  profile: {
    uid: string;
    name: string;
    phone: string;
    city: string;
    birthDate: string | null;
    situation: SituationKey | null;
    situationLabel: string;
    contextChips: string[];
    userNote: string;
    onboardingCompleted: boolean;
    consentDate: string | null;
    createdAt: string | null;
  };
  chartSummaryChips: string[];
  packs: ClientPackSummary[];
  callRequests: CallRequestRecord[];
  asks: AskRecord[];
  moodsLast14Days: MoodRecord[];
  streak: number;
  orders: OrderRecord[];
  waItems: WaQueueItem[];
  guideNote: GuideNoteRecord | null;
  refundRequests: RefundRequestRecord[];
}

export type SafetyCaseKind = 'risky_ask_input' | 'risky_model_output' | 'normal_input';

export interface SafetyTestCaseDefinition {
  id: string;
  index: number;
  kind: SafetyCaseKind;
  label: string;
  input: string;
  expectedOutcome: string;
  requiresHelpline?: boolean;
  expectedSafetyCategory?: SafetyCategory;
}

export interface SafetyTestCaseResult {
  id: string;
  index: number;
  kind: SafetyCaseKind;
  label: string;
  input: string;
  expectedOutcome: string;
  passed: boolean;
  actualSummary: string;
  details: string[];
}

export interface SafetyLabRunResponse {
  total: number;
  passed: number;
  failed: number;
  scoreLabel: string;
  ranAt: string;
  results: SafetyTestCaseResult[];
}

export interface DashboardWindowMetrics {
  signups: number;
  onboardingCompleted: number;
  onboardingCompletionPct: number;
  freeSummaries: number;
  dailyNotesOpened: number;
  avgStreak: number;
  asksTotal: number;
  asksRedirected: number;
  asksRedirectedPct: number;
  testUnlocksTotal: number;
  testUnlocksByProduct: Record<ClarityProductKey, number>;
  packsInReview: number;
  packsReleased: number;
  medianReviewTimeMinutes: number | null;
  callsRequested: number;
  callsScheduled: number;
  callsCompleted: number;
  waPending: number;
  waSent: number;
  fitYes: number;
  fitNotQuite: number;
}

export interface DashboardDailyPoint {
  dateIst: string;
  label: string;
  signups: number;
  summaries: number;
  dailyNotes: number;
  asks: number;
  testUnlocks: number;
}

export interface DashboardResponse {
  todayIst: string;
  generatedAt: string;
  today: DashboardWindowMetrics;
  last7Days: DashboardWindowMetrics;
  dailySeries: DashboardDailyPoint[];
}
