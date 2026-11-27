import type {
  AskAnswer,
  AskApiResponse,
  BirthChartApiResponse,
  BirthPlace,
  CallApiResponse,
  DailyNotePayload,
  DecisionSessionApiResponse,
  EngineApiResponse,
  GuideApiResponse,
  HomeApiResponse,
  OnboardingApiResponse,
  PayItemKey,
  PaymentCatalogResponse,
  PlanApiResponse,
  ProfileApiResponse,
  RangeKey,
  ReportApiResponse,
  ReportKey,
  RetreatApiResponse,
  ServicesApiResponse,
  SituationKey,
} from '../types/divtara';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`Request failed (${res.status}) for ${url}`);
  }
  return res.json() as Promise<T>;
}

function qs(params: Record<string, string | number | null | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      search.set(k, String(v));
    }
  });
  const str = search.toString();
  return str ? `?${str}` : '';
}

export const api = {
  getOnboarding: () => fetchJson<OnboardingApiResponse>('/api/onboarding'),

  getHome: (params: {
    situation: SituationKey;
    ctx: number[];
    range: RangeKey;
    mood: number | null;
    name: string;
  }) =>
    fetchJson<HomeApiResponse>(
      `/api/home${qs({
        situation: params.situation,
        ctx: params.ctx.join(','),
        range: params.range,
        mood: params.mood,
        name: params.name,
      })}`
    ),

  getPlan: (params: {situation: SituationKey; ctx: number[]}) =>
    fetchJson<PlanApiResponse>(
      `/api/plan${qs({
        situation: params.situation,
        ctx: params.ctx.join(','),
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
};
