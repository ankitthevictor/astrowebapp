import type {
  AnyContentRow,
  AskAnswer,
  AskApiResponse,
  AskStateResponse,
  BirthChartApiResponse,
  BirthPlace,
  CallApiResponse,
  CallLanguage,
  CallListFilter,
  CallRequestRecord,
  CallTimeWindow,
  ChartInput,
  ChartResult,
  ClarityPackRecord,
  ClarityProductKey,
  ClientDetailResponse,
  ClientListItem,
  ConsoleCounts,
  ContentCollectionName,
  ContentStatus,
  DailyNotePayload,
  DailyStatusResponse,
  DashboardResponse,
  DecisionSessionApiResponse,
  EngineApiResponse,
  EntitlementRecord,
  FcmTokenRecord,
  FeedbackSubmission,
  FreeSummaryRecord,
  GuideApiResponse,
  GuideNoteRecord,
  HomeApiResponse,
  MoodLabel,
  OnboardingApiResponse,
  OpenDailyNoteResponse,
  OrderRecord,
  PackPlanContent,
  PackStatus,
  PayItemKey,
  PaymentCatalogResponse,
  PaymentsMode,
  PlanApiResponse,
  ProductCatalogEntry,
  ProfileApiResponse,
  PushConfigResponse,
  RangeKey,
  RefundRequestRecord,
  ReportApiResponse,
  ReportKey,
  RetreatApiResponse,
  SafetyLabRunResponse,
  SafetyTestCaseDefinition,
  SaveMoodResponse,
  SelfCheckReport,
  ServicesApiResponse,
  SituationKey,
  SubmitAskResponse,
  WaQueueItem,
  WaQueueStatus,
} from '../types/divtara';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let errMsg = `Request failed (${res.status}) for ${url}`;
    try {
      const body = (await res.json()) as {error?: string};
      if (body?.error) errMsg = body.error;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(errMsg);
  }
  return res.json() as Promise<T>;
}

function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      search.set(k, String(v));
    }
  });
  const str = search.toString();
  return str ? `?${str}` : '';
}

export interface AdminContentStatusResponse {
  collections: readonly ContentCollectionName[];
  counts: Record<ContentCollectionName, number>;
  loadedAt: string;
  cacheTtlMs: number;
  storageMode: 'firestore' | 'memory';
  lastFirestoreError: string | null;
}

export interface PaymentsConfigResponse {
  mode: PaymentsMode;
  testUnlockAvailableOnHost: boolean;
  products: Record<ClarityProductKey, ProductCatalogEntry>;
}

export const api = {
  getOnboarding: () => fetchJson<OnboardingApiResponse>('/api/onboarding'),

  getHome: (params: {
    situation: SituationKey;
    ctx: number[];
    range: RangeKey;
    mood: number | null;
    name: string;
    taraQuality?: 'supportive' | 'neutral' | 'cautious';
    chandrashtama?: boolean;
    sadeSati?: boolean;
  }) =>
    fetchJson<HomeApiResponse>(
      `/api/home${qs({
        situation: params.situation,
        ctx: params.ctx.join(','),
        range: params.range,
        mood: params.mood,
        name: params.name,
        taraQuality: params.taraQuality,
        chandrashtama: params.chandrashtama ? '1' : undefined,
        sadeSati: params.sadeSati ? '1' : undefined,
      })}`
    ),

  getPlan: (params: {situation: SituationKey; ctx: number[]; seed?: string}) =>
    fetchJson<PlanApiResponse>(
      `/api/plan${qs({
        situation: params.situation,
        ctx: params.ctx.join(','),
        seed: params.seed,
      })}`
    ),

  getAsk: (situation: SituationKey) =>
    fetchJson<AskApiResponse>(`/api/ask${qs({situation})}`),

  postAsk: (payload: {
    situation: SituationKey;
    ctx: number[];
    question: string;
    suggestionIndex: number;
  }) =>
    fetchJson<AskAnswer>('/api/ask', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    }),

  getGuide: (situation: SituationKey, name: string) =>
    fetchJson<GuideApiResponse>(`/api/guide${qs({situation, name})}`),

  getServices: () => fetchJson<ServicesApiResponse>('/api/services'),

  getChart: () => fetchJson<BirthChartApiResponse>('/api/chart'),

  getToday: (params: {situation: SituationKey; ctx: number[]; mood: number | null}) =>
    fetchJson<DailyNotePayload>(
      `/api/today${qs({
        situation: params.situation,
        ctx: params.ctx.join(','),
        mood: params.mood,
      })}`
    ),

  getProfile: (params: {situation: SituationKey; ctx: number[]}) =>
    fetchJson<ProfileApiResponse>(
      `/api/profile${qs({
        situation: params.situation,
        ctx: params.ctx.join(','),
      })}`
    ),

  getEngine: () => fetchJson<EngineApiResponse>('/api/engine'),

  getReport: (reportKey: ReportKey) =>
    fetchJson<ReportApiResponse>(`/api/reports/${encodeURIComponent(reportKey)}`),

  getSession: (params: {situation: SituationKey; ctx: number[]}) =>
    fetchJson<DecisionSessionApiResponse>(
      `/api/session${qs({
        situation: params.situation,
        ctx: params.ctx.join(','),
      })}`
    ),

  getRetreat: (name: string) =>
    fetchJson<RetreatApiResponse>(`/api/retreat${qs({name})}`),

  getCall: (situation: SituationKey) =>
    fetchJson<CallApiResponse>(`/api/call${qs({situation})}`),

  getPaymentItems: () => fetchJson<PaymentCatalogResponse>('/api/payments/items'),

  confirmPayment: (item: PayItemKey, method: number) =>
    fetchJson<{ok: boolean; item: PayItemKey; label: string; amount: number}>(
      '/api/payments/confirm',
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({item, method}),
      }
    ),

  searchPlaces: (query: string) =>
    fetchJson<{places: BirthPlace[]}>('/api/places/search', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({query}),
    }),

  computeUserChart: (input: ChartInput, idToken: string) =>
    fetchJson<{
      chart: ChartResult;
      cached: boolean;
      cacheSource: 'firestore' | 'memory' | 'computed';
    }>('/api/chart/compute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(input),
    }),

  deleteUserChartCache: (idToken: string) =>
    fetchJson<{ok: boolean}>('/api/chart/cache', {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }),

  getSummary: (idToken: string) =>
    fetchJson<{summary: FreeSummaryRecord | null}>('/api/summary', {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }),

  generateSummary: (
    payload: ChartInput & {
      situation: SituationKey;
      contextAnswers: number[];
      note?: string;
      forceRegenerate?: boolean;
    },
    idToken: string
  ) =>
    fetchJson<{
      summary: FreeSummaryRecord;
      chart: ChartResult;
      cached: boolean;
      persistedToFirestore: boolean;
    }>('/api/summary/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    }),

  deleteSummary: (idToken: string) =>
    fetchJson<{ok: boolean}>('/api/summary', {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }),

  submitFeedback: (payload: FeedbackSubmission, idToken: string) =>
    fetchJson<{ok: boolean; id: string; persistedToFirestore: boolean}>('/api/feedback', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    }),

  adminComputeChart: (input: ChartInput, idToken?: string | null) =>
    fetchJson<{chart: ChartResult}>('/api/admin/chart/compute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
      },
      body: JSON.stringify(input),
    }),

  adminRunSelfCheck: (count = 200, idToken?: string | null) =>
    fetchJson<SelfCheckReport>('/api/admin/chart/self-check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
      },
      body: JSON.stringify({count}),
    }),

  adminGetContentStatus: (idToken?: string | null) =>
    fetchJson<AdminContentStatusResponse>('/api/admin/content/status', {
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),

  adminListContent: <T extends AnyContentRow = AnyContentRow>(
    collection: ContentCollectionName,
    idToken?: string | null
  ) =>
    fetchJson<{
      collection: ContentCollectionName;
      rows: T[];
      loadedAt: string;
      storageMode: 'firestore' | 'memory';
    }>(`/api/admin/content/${encodeURIComponent(collection)}`, {
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),

  adminSaveContentRow: (
    collection: ContentCollectionName,
    row: Record<string, unknown>,
    idToken?: string | null
  ) =>
    fetchJson<{ok: boolean; row: AnyContentRow; storageMode: 'firestore' | 'memory'}>(
      `/api/admin/content/${encodeURIComponent(collection)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify(row),
      }
    ),

  adminSetContentStatus: (
    collection: ContentCollectionName,
    id: string,
    status: ContentStatus,
    idToken?: string | null
  ) =>
    fetchJson<{ok: boolean; row: AnyContentRow; storageMode: 'firestore' | 'memory'}>(
      `/api/admin/content/${encodeURIComponent(collection)}/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify({status}),
      }
    ),

  adminReloadContent: (idToken?: string | null) =>
    fetchJson<{
      ok: boolean;
      counts: Record<ContentCollectionName, number>;
      loadedAt: string;
      storageMode: 'firestore' | 'memory';
      lastFirestoreError: string | null;
    }>('/api/admin/content/reload', {
      method: 'POST',
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),

  adminSeedContent: (idToken?: string | null) =>
    fetchJson<{
      ok: boolean;
      seededCount: number;
      storageMode: 'firestore' | 'memory';
      error: string | null;
    }>('/api/admin/content/seed', {
      method: 'POST',
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),

  // ---- Step 7 + 8: Test-mode payments, entitlements, Clarity Packs, & Guide Review ----
  getPaymentsConfig: () => fetchJson<PaymentsConfigResponse>('/api/payments/config'),

  getEntitlement: (idToken: string) =>
    fetchJson<{entitlement: EntitlementRecord | null}>('/api/entitlements/me', {
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  testUnlockOrder: (product: ClarityProductKey, idToken: string) =>
    fetchJson<{
      ok: boolean;
      matchedBy: 'preview_host' | 'phone_allowlist';
      order: OrderRecord;
      entitlement: EntitlementRecord;
      persistedToFirestore: boolean;
    }>('/api/orders/test-unlock', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({product}),
    }),

  getLatestPack: (idToken: string) =>
    fetchJson<{pack: ClarityPackRecord | null}>('/api/packs/latest', {
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  generateClarityPack: (
    payload: ChartInput & {
      situation: SituationKey;
      contextAnswers: number[];
      note?: string;
      userName?: string;
    },
    idToken: string
  ) =>
    fetchJson<{
      ok: boolean;
      pack: ClarityPackRecord;
      persistedToFirestore: boolean;
    }>('/api/packs/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    }),

  togglePackStep: (packId: string, stepIndex: number, done: boolean, idToken: string) =>
    fetchJson<{
      ok: boolean;
      pack: ClarityPackRecord;
      persistedToFirestore: boolean;
    }>(`/api/packs/${encodeURIComponent(packId)}/steps`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({stepIndex, done}),
    }),

  deleteUserPacks: (idToken: string) =>
    fetchJson<{ok: boolean}>('/api/packs', {
      method: 'DELETE',
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  devGrantAdmin: (idToken: string) =>
    fetchJson<{
      ok: boolean;
      uid: string;
      customClaimsUpdated: boolean;
      adminDocCreated: boolean;
      devMemoryAdminActive: boolean;
      iamNote: string | null;
    }>('/api/dev/grant-admin', {
      method: 'POST',
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  consoleListPacks: (status: PackStatus | 'all' = 'in_review', idToken?: string | null) =>
    fetchJson<{packs: ClarityPackRecord[]; role: string}>(
      `/api/console/packs${qs({status})}`,
      {
        headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
      }
    ),

  consoleSavePackEdits: (
    packId: string,
    payload: {plan?: Partial<PackPlanContent>; guideNotes?: string},
    idToken?: string | null
  ) =>
    fetchJson<{ok: boolean; pack: ClarityPackRecord; persistedToFirestore: boolean}>(
      `/api/console/packs/${encodeURIComponent(packId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify(payload),
      }
    ),

  consoleApprovePack: (
    packId: string,
    payload?: {plan?: Partial<PackPlanContent>; guideNotes?: string},
    idToken?: string | null
  ) =>
    fetchJson<{ok: boolean; pack: ClarityPackRecord; persistedToFirestore: boolean}>(
      `/api/console/packs/${encodeURIComponent(packId)}/approve`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify(payload ?? {}),
      }
    ),

  consoleSendBackPack: (packId: string, feedback: string, idToken?: string | null) =>
    fetchJson<{ok: boolean; pack: ClarityPackRecord; persistedToFirestore: boolean}>(
      `/api/console/packs/${encodeURIComponent(packId)}/send-back`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify({feedback}),
      }
    ),

  // ---- Step 11: Guide Call Requests, Ops Calls Console, WhatsApp Queue, & Daily Push ----
  getLatestCallRequest: (idToken: string) =>
    fetchJson<{callRequest: CallRequestRecord | null}>('/api/calls/latest', {
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  createCallRequest: (
    payload: {
      packId?: string | null;
      userName?: string;
      windows: CallTimeWindow[];
      language: CallLanguage;
      question: string;
    },
    idToken: string
  ) =>
    fetchJson<{ok: boolean; callRequest: CallRequestRecord; persistedToFirestore: boolean}>(
      '/api/calls/request',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      }
    ),

  deleteUserCalls: (idToken: string) =>
    fetchJson<{ok: boolean}>('/api/calls', {
      method: 'DELETE',
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  consoleListCalls: (filter: CallListFilter = 'needs_scheduling', idToken?: string | null) =>
    fetchJson<{calls: CallRequestRecord[]; filter: CallListFilter; role: string}>(
      `/api/console/calls${qs({filter})}`,
      {
        headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
      }
    ),

  consoleMarkCallConfirming: (callId: string, idToken?: string | null) =>
    fetchJson<{ok: boolean; callRequest: CallRequestRecord; persistedToFirestore: boolean}>(
      `/api/console/calls/${encodeURIComponent(callId)}/confirming`,
      {
        method: 'POST',
        headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
      }
    ),

  consoleScheduleCall: (
    callId: string,
    payload: {scheduledAt: string; meetLink: string; guideName: string},
    idToken?: string | null
  ) =>
    fetchJson<{ok: boolean; callRequest: CallRequestRecord; persistedToFirestore: boolean}>(
      `/api/console/calls/${encodeURIComponent(callId)}/schedule`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify(payload),
      }
    ),

  consoleCompleteCall: (callId: string, nextStep: string, idToken?: string | null) =>
    fetchJson<{ok: boolean; callRequest: CallRequestRecord; persistedToFirestore: boolean}>(
      `/api/console/calls/${encodeURIComponent(callId)}/complete`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify({nextStep}),
      }
    ),

  consoleCancelCall: (callId: string, reason?: string, idToken?: string | null) =>
    fetchJson<{ok: boolean; callRequest: CallRequestRecord; persistedToFirestore: boolean}>(
      `/api/console/calls/${encodeURIComponent(callId)}/cancel`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify({reason}),
      }
    ),

  consoleListWhatsapp: (status: WaQueueStatus | 'all' = 'pending', idToken?: string | null) =>
    fetchJson<{items: WaQueueItem[]; status: WaQueueStatus | 'all'}>(
      `/api/console/whatsapp${qs({status})}`,
      {
        headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
      }
    ),

  consoleMarkWhatsappSent: (itemId: string, idToken?: string | null) =>
    fetchJson<{ok: boolean; item: WaQueueItem; persistedToFirestore: boolean}>(
      `/api/console/whatsapp/${encodeURIComponent(itemId)}/sent`,
      {
        method: 'POST',
        headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
      }
    ),

  consoleSkipWhatsapp: (itemId: string, idToken?: string | null) =>
    fetchJson<{ok: boolean; item: WaQueueItem; persistedToFirestore: boolean}>(
      `/api/console/whatsapp/${encodeURIComponent(itemId)}/skip`,
      {
        method: 'POST',
        headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
      }
    ),

  consoleScanDueWhatsapp: (idToken?: string | null) =>
    fetchJson<{
      ok: boolean;
      summary: {
        checkedCalls: number;
        enqueuedCallReminders: number;
        checkedReleasedPacks: number;
        enqueuedDay7CheckIns: number;
        enqueuedDay30CheckIns: number;
        ranAt: string;
      };
    }>('/api/console/whatsapp/scan-due', {
      method: 'POST',
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),

  getPushConfig: () => fetchJson<PushConfigResponse>('/api/push/config'),

  registerPushToken: (token: string, userAgent: string, idToken: string) =>
    fetchJson<{ok: boolean; record: FcmTokenRecord; persistedToFirestore: boolean}>(
      '/api/push/tokens',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({token, userAgent}),
      }
    ),

  deletePushTokens: (idToken: string) =>
    fetchJson<{ok: boolean}>('/api/push/tokens', {
      method: 'DELETE',
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  // ---- Step 9: Daily Note, Mood & IST Streak ----
  getDailyStatus: (idToken: string) =>
    fetchJson<DailyStatusResponse>('/api/daily-note/status', {
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  openDailyNote: (
    payload: {
      situation: SituationKey;
      contextAnswers?: number[];
      chartInput?: ChartInput;
    },
    idToken: string
  ) =>
    fetchJson<OpenDailyNoteResponse>('/api/daily-note/open', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    }),

  saveDailyMood: (mood: MoodLabel, idToken: string) =>
    fetchJson<SaveMoodResponse>('/api/daily-note/mood', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({mood}),
    }),

  deleteUserDailyData: (idToken: string) =>
    fetchJson<{ok: boolean}>('/api/daily-note', {
      method: 'DELETE',
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  // ---- Step 10: Ask Divtara (Quota, Classifier, Cache, Grounded 3-part Answer) ----
  getAskState: (situation: SituationKey, idToken: string) =>
    fetchJson<AskStateResponse>(`/api/ask/state${qs({situation})}`, {
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  submitAskQuestion: async (
    payload: {
      question: string;
      situation: SituationKey;
      contextAnswers?: number[];
      chartInput?: ChartInput;
      note?: string;
    },
    idToken: string
  ): Promise<SubmitAskResponse> => {
    const res = await fetch('/api/ask/question', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (res.status === 429) {
      return (await res.json()) as SubmitAskResponse;
    }

    if (!res.ok) {
      let errMsg = `Request failed (${res.status}) for /api/ask/question`;
      try {
        const body = (await res.json()) as {error?: string};
        if (body?.error) errMsg = body.error;
      } catch {
        // ignore non-JSON body
      }
      throw new Error(errMsg);
    }

    return (await res.json()) as SubmitAskResponse;
  },

  deleteUserAsks: (idToken: string) =>
    fetchJson<{ok: boolean}>('/api/ask', {
      method: 'DELETE',
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  // ---- Steps 12 + 13 + 15: Console Home, Clients, Safety Lab, Dashboard, & Full DPDP Deletion ----
  deleteAllAccountData: (idToken: string) =>
    fetchJson<{ok: boolean; uid: string; deletedCollections: string[]}>('/api/account/data', {
      method: 'DELETE',
      headers: {Authorization: `Bearer ${idToken}`},
    }),

  consoleGetCounts: (idToken?: string | null) =>
    fetchJson<{counts: ConsoleCounts}>('/api/console/counts', {
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),

  consoleSearchClients: (q = '', idToken?: string | null) =>
    fetchJson<{clients: ClientListItem[]; total: number}>(
      `/api/console/clients${qs({q: q.trim() || undefined})}`,
      {
        headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
      }
    ),

  consoleGetClient: (uid: string, idToken?: string | null) =>
    fetchJson<ClientDetailResponse>(`/api/console/clients/${encodeURIComponent(uid)}`, {
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),

  consoleSaveGuideNote: (uid: string, note: string, idToken?: string | null) =>
    fetchJson<{ok: boolean; record: GuideNoteRecord; persistedToFirestore: boolean}>(
      `/api/console/clients/${encodeURIComponent(uid)}/notes`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify({note}),
      }
    ),

  consoleCreateRefundRequest: (
    uid: string,
    payload: {orderId?: string | null; reason?: string},
    idToken?: string | null
  ) =>
    fetchJson<{ok: boolean; record: RefundRequestRecord; persistedToFirestore: boolean}>(
      `/api/console/clients/${encodeURIComponent(uid)}/refund-request`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
        },
        body: JSON.stringify(payload),
      }
    ),

  consoleGetSafetyCases: (idToken?: string | null) =>
    fetchJson<{cases: SafetyTestCaseDefinition[]; total: number}>('/api/console/safety', {
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),

  consoleRunSafetyLab: (idToken?: string | null) =>
    fetchJson<SafetyLabRunResponse>('/api/console/safety/run', {
      method: 'POST',
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),

  consoleGetDashboard: (idToken?: string | null) =>
    fetchJson<DashboardResponse>('/api/console/dashboard', {
      headers: idToken ? {Authorization: `Bearer ${idToken}`} : undefined,
    }),
};
