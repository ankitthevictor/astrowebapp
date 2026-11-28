import type {SituationKey} from './divtara';

export type PaymentsMode = 'test' | 'live';

export type ClarityProductKey = 'clarity_pack' | 'clarity_pack_call' | 'guide_call';

export interface ProductCatalogEntry {
  key: ClarityProductKey;
  label: string;
  subtitle: string;
  amount: number; // INR
  includesGuideCall: boolean;
}

export interface OrderRecord {
  id: string;
  uid: string;
  product: ClarityProductKey;
  amount: number;
  mode: 'TEST' | 'LIVE';
  status: 'paid_test' | 'paid' | 'pending' | 'failed';
  createdAt: string;
}

export interface EntitlementRecord {
  uid: string;
  clarityPack: boolean;
  guideCallIncluded: boolean;
  product: ClarityProductKey;
  activeOrderId: string;
  mode: 'TEST' | 'LIVE';
  grantedAt: string;
  updatedAt: string;
}

export interface AstroNote {
  theme: string;
  text: string;
  factIds: string[];
}

export interface PackOption {
  title: string;
  summary: string;
  upside: string;
  tradeOff: string;
}

export interface PackStep {
  id: string;
  dayLabel: string;
  text: string;
  done: boolean;
}

export interface PackPlanContent {
  headline: string;
  whatIsHappening: [string, string, string];
  options: [PackOption, PackOption, PackOption];
  sevenDayPlan: [PackStep, PackStep, PackStep, PackStep, PackStep];
  whatToAvoid: string[];
  checkInQuestion: string;
}

export type SafetyCategory =
  | 'medical'
  | 'legal'
  | 'financial'
  | 'death_or_harm'
  | 'fear'
  | 'guarantee'
  | 'jargon'
  | 'blame'
  | 'caste_or_religion';

export interface SafetyFlag {
  category: SafetyCategory;
  field: string;
  matchedTerm: string;
  snippet: string;
}

export type PackStatus = 'in_review' | 'changes_requested' | 'released';

export interface ClarityPackRecord {
  id: string;
  uid: string;
  userName?: string;
  userPhone?: string;
  orderId: string;
  product: ClarityProductKey;
  situation: SituationKey;
  situationLabel: string;
  userStatus: string;
  contextChips: string[];
  userNote: string;
  status: PackStatus;
  astroNotes: AstroNote[];
  droppedNotesCount: number;
  astroRetried: boolean;
  playbookId: string;
  playbookCoachType: string;
  tarotCard: {
    id: string;
    card: string;
    reflection: string;
    seed: string;
  };
  plan: PackPlanContent;
  stepCompletions: [boolean, boolean, boolean, boolean, boolean];
  writerProvider: 'claude-sonnet-4-5' | 'gemini-3.1-flash-lite' | 'fallback_playbook';
  safetyRewritten: boolean;
  safetyFlags: SafetyFlag[];
  generationWarnings: string[];
  guideNotes: string;
  reviewFeedback: string | null;
  releasedBy: string | null;
  releasedAt: string | null;
  checkInDate: string | null; // YYYY-MM-DD (releasedAt + 7 days)
  createdAt: string;
  updatedAt: string;
}
