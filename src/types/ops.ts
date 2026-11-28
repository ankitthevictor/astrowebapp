export type CallWindowSlot = 'Morning' | 'Afternoon' | 'Evening';

export interface CallTimeWindow {
  date: string; // YYYY-MM-DD
  slot: CallWindowSlot;
}

export type CallLanguage = 'English' | 'Hindi' | 'Hinglish' | 'Kannada';

export type CallRequestStatus =
  | 'requested'
  | 'confirming'
  | 'scheduled'
  | 'completed'
  | 'cancelled';

export type CallListFilter =
  | 'needs_scheduling'
  | 'today'
  | 'upcoming'
  | 'requested'
  | 'confirming'
  | 'scheduled'
  | 'completed'
  | 'cancelled'
  | 'all';

export interface CallRequestRecord {
  id: string;
  uid: string;
  packId: string | null;
  userName: string;
  userPhone: string;
  windows: CallTimeWindow[];
  language: CallLanguage;
  question: string;
  status: CallRequestStatus;
  scheduledAt: string | null; // ISO-8601 UTC timestamp
  meetLink: string | null;
  guideName: string | null;
  nextStep: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export type WaTriggerKey =
  | 'plan_released'
  | 'call_scheduled'
  | 'call_reminder'
  | 'next_step_saved'
  | 'checkin_day_7'
  | 'checkin_day_30';

export type WaQueueStatus = 'pending' | 'sent' | 'skipped';

export interface WaQueueItem {
  id: string;
  dedupeKey: string;
  trigger: WaTriggerKey;
  uid: string;
  refId: string;
  recipientName: string;
  recipientPhone: string;
  normalizedPhone: string;
  messageText: string;
  waMeUrl: string;
  status: WaQueueStatus;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
  sentBy: string | null;
  skippedAt: string | null;
  skippedBy: string | null;
}

export interface FcmTokenRecord {
  id: string;
  uid: string;
  token: string;
  userAgent: string;
  createdAt: string;
  updatedAt: string;
}

export interface PushConfigResponse {
  enabled: boolean;
  vapidKey: string | null;
}
