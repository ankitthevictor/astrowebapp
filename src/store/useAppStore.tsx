import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {onAuthStateChanged, signOut} from 'firebase/auth';
import {doc, serverTimestamp, setDoc, updateDoc} from 'firebase/firestore';
import {api, type PaymentsConfigResponse} from '../lib/api';
import {auth, db} from '../lib/firebase';
import {
  deleteAllUserData,
  fetchUserProfile,
  saveOnboardingProfile,
  saveUserConsent,
  seedCitiesCollectionIfAdmin,
  updateUserProfile,
} from '../lib/userProfileService';
import {
  formatBirthPlaceDisplay,
  validateProfileFields,
  type ProfileValidationInput,
} from '../lib/validation';
import {
  dismissPushPrompt,
  enableDailyNotePush,
  getDailyNoteOpenCount,
  getNotificationPermission,
  incrementDailyNoteOpenCount,
  isPushPromptDismissed,
} from '../lib/pushNotifications';
import type {
  AskRecord,
  AskState,
  AskStateResponse,
  BirthPlace,
  CallLanguage,
  CallRequestRecord,
  CallTimeWindow,
  ChartResult,
  ClarityPackRecord,
  ClarityProductKey,
  DailyStatusResponse,
  EntitlementRecord,
  FirestoreUserProfile,
  FreeSummaryRecord,
  MoodLabel,
  OnboardingApiResponse,
  OverlayId,
  PayItemKey,
  PaymentCatalogResponse,
  PaymentState,
  PushConfigResponse,
  RangeKey,
  ReportKey,
  ScreenId,
  SituationKey,
  TabId,
  TimeConfidence,
  TodayNoteState,
} from '../types/divtara';

const DEFAULT_CONTEXT: Record<SituationKey, number[]> = {
  career: [0, 2, 0],
  love: [3, 1, 0],
  money: [0, 1, 2],
  family: [0, 0, 0],
  decision: [0, 1, 0],
  stuck: [1, 0, 1],
};

const SLOTS = [
  'Today · 7:30 PM',
  'Tomorrow · 8:00 AM',
  'Sat · 11:00 AM',
  'Sun · 6:00 PM',
];

function cloneDefaultContext(): Record<SituationKey, number[]> {
  return {
    career: DEFAULT_CONTEXT.career.slice(),
    love: DEFAULT_CONTEXT.love.slice(),
    money: DEFAULT_CONTEXT.money.slice(),
    family: DEFAULT_CONTEXT.family.slice(),
    decision: DEFAULT_CONTEXT.decision.slice(),
    stuck: DEFAULT_CONTEXT.stuck.slice(),
  };
}

export interface AppState {
  authReady: boolean;
  uid: string | null;
  phone: string | null;
  hasConsent: boolean;
  consentAcceptedAt: string | null;
  onboardingCompleted: boolean;
  screen: ScreenId;
  tab: TabId;
  overlay: OverlayId;
  name: string;
  dob: string;
  tob: string;
  timeConfidence: TimeConfidence;
  pob: string;
  birthPlace: BirthPlace | null;
  sit: SituationKey;
  ctx: Record<SituationKey, number[]>;
  note: string;
  paid: boolean;
  booked: boolean;
  callDone: boolean;
  member: boolean;
  owned: Partial<Record<ReportKey, boolean>>;
  sessionBooked: boolean;
  steps: [boolean, boolean, boolean];
  fit: 'yes' | 'no' | 'sent' | null;
  slot: number;
  pay: PaymentState | null;
  practice: number;
  streak: number;
  range: RangeKey;
  ask: AskState;
  today: TodayNoteState;
  chat: string[] | null;
  toastMessage: string | null;
  toastVisible: boolean;
  onboarding: OnboardingApiResponse | null;
  paymentCatalog: PaymentCatalogResponse['items'] | null;
  paymentsConfig: PaymentsConfigResponse | null;
  entitlement: EntitlementRecord | null;
  pack: ClarityPackRecord | null;
  packGenerating: boolean;
  packError: string | null;
  chart: ChartResult | null;
  chartLoading: boolean;
  summary: FreeSummaryRecord | null;
  summaryLoading: boolean;
  summaryError: string | null;
  callRequest: CallRequestRecord | null;
  pushConfig: PushConfigResponse;
  dailyNoteOpens: number;
  pushPromptDismissed: boolean;
  pushOptedIn: boolean;
  dailyStatus: DailyStatusResponse | null;
  dailyNoteLoading: boolean;
  dailyMoodSaving: boolean;
  askState: AskStateResponse | null;
  askCurrentRecord: AskRecord | null;
  askQuotaExceeded: boolean;
  askQuotaMessage: string | null;
  askLastCached: boolean;
}

interface AppStoreValue {
  state: AppState;
  initials: string;
  greeting: string;
  currentStreak: number;
  shouldShowPushOptIn: boolean;
  goScreen: (screen: ScreenId) => void;
  setTab: (tab: TabId) => void;
  openOverlay: (overlay: OverlayId) => void;
  closeOverlay: () => void;
  openTodayNote: () => void;
  selectMood: (mood: number) => void;
  submitDailyMood: (mood: MoodLabel) => Promise<void>;
  revealTodayCard: () => void;
  completeTodayNote: () => void;
  closeTodayNote: () => void;
  setName: (name: string) => void;
  setDob: (dob: string) => void;
  setTob: (tob: string) => void;
  setTimeConfidence: (confidence: TimeConfidence) => void;
  setPob: (pob: string) => void;
  setBirthPlace: (place: BirthPlace | null) => void;
  setSituation: (sit: SituationKey) => void;
  setContextOption: (qIndex: number, optionIndex: number) => void;
  setNote: (note: string) => void;
  setRange: (range: RangeKey) => void;
  setFit: (fit: 'yes' | 'no' | 'sent') => void;
  submitFitFeedback: (fit: 'yes' | 'no', comment?: string, fitLine?: string) => Promise<void>;
  generateUserSummary: (forceRegenerate?: boolean) => Promise<FreeSummaryRecord | null>;
  toggleStep: (index: number) => void;
  togglePractice: (index: number) => void;
  setSlot: (slotIndex: number) => void;
  sendChatReply: (message: string) => void;
  completeCall: () => void;
  openEditContext: () => void;
  askQuestion: (question: string, suggestionIndex: number) => Promise<void>;
  selectAskHistoryItem: (record: AskRecord) => void;
  refreshAskState: () => Promise<void>;
  openPay: (item: PayItemKey) => void;
  cancelPay: () => void;
  setPayMethod: (method: number) => void;
  confirmPay: () => void;
  unlockWithTestMode: (product: ClarityProductKey) => Promise<{ok: true} | {ok: false; error: string}>;
  generateUserClarityPack: () => Promise<ClarityPackRecord | null>;
  refreshUserPack: () => Promise<ClarityPackRecord | null>;
  toggleClarityPackStep: (stepIndex: number) => Promise<void>;
  submitCallRequest: (payload: {
    windows: CallTimeWindow[];
    language: CallLanguage;
    question: string;
  }) => Promise<{ok: true; callRequest: CallRequestRecord} | {ok: false; error: string}>;
  refreshCallRequest: () => Promise<CallRequestRecord | null>;
  enableDailyPushNotifications: () => Promise<{ok: true} | {ok: false; error: string}>;
  dismissDailyPushPrompt: () => void;
  showToast: (message: string) => void;
  submitConsent: () => Promise<void>;
  completeOnboarding: () => Promise<{ok: true} | {ok: false; error: string}>;
  saveProfileEdits: (
    input: ProfileValidationInput
  ) => Promise<{ok: true} | {ok: false; error: string}>;
  deleteAccountAndData: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

function hydrateFromFirestoreProfile(
  prev: AppState,
  profile: FirestoreUserProfile,
  routeToHome: boolean
): AppState {
  const sit = profile.situation ?? prev.sit;
  const nextCtx = cloneDefaultContext();
  if (profile.contextAnswers && profile.contextAnswers.length === 3) {
    nextCtx[sit] = profile.contextAnswers.slice();
  }
  const timeConfidence: TimeConfidence = profile.timeConfidence ?? 'exact';
  const birthPlace = profile.birthPlace ?? null;

  return {
    ...prev,
    authReady: true,
    uid: profile.uid,
    phone: profile.phone,
    hasConsent: Boolean(profile.consent?.isOver18 && profile.consent?.acceptedDataUse),
    consentAcceptedAt: profile.consent?.acceptedAt ?? null,
    onboardingCompleted: profile.onboardingCompleted,
    name: profile.name ?? '',
    dob: profile.birthDate ?? '',
    tob: timeConfidence === 'unknown' ? '' : (profile.birthTime ?? ''),
    timeConfidence,
    birthPlace,
    pob: formatBirthPlaceDisplay(birthPlace),
    sit,
    ctx: nextCtx,
    note: profile.note ?? '',
    screen: routeToHome
      ? 'app'
      : profile.onboardingCompleted
        ? 'app'
        : profile.consent?.isOver18 && profile.consent?.acceptedDataUse
          ? 'about'
          : 'consent',
    tab: routeToHome || profile.onboardingCompleted ? 'home' : prev.tab,
  };
}

export const AppStoreProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [state, setState] = useState<AppState>({
    authReady: false,
    uid: null,
    phone: null,
    hasConsent: false,
    consentAcceptedAt: null,
    onboardingCompleted: false,
    screen: 'welcome',
    tab: 'home',
    overlay: null,
    name: '',
    dob: '',
    tob: '',
    timeConfidence: 'exact',
    pob: '',
    birthPlace: null,
    sit: 'career',
    ctx: cloneDefaultContext(),
    note: '',
    paid: false,
    booked: false,
    callDone: false,
    member: false,
    owned: {},
    sessionBooked: false,
    steps: [false, false, false],
    fit: null,
    slot: 0,
    pay: null,
    practice: 2,
    streak: 0,
    range: 'today',
    ask: {
      cur: null,
      thinking: false,
      used: false,
      extra: 0,
      hist: [],
    },
    today: {
      stage: 2,
      mood: null,
      done: false,
    },
    chat: null,
    toastMessage: null,
    toastVisible: false,
    onboarding: null,
    paymentCatalog: null,
    paymentsConfig: null,
    entitlement: null,
    pack: null,
    packGenerating: false,
    packError: null,
    chart: null,
    chartLoading: false,
    summary: null,
    summaryLoading: false,
    summaryError: null,
    callRequest: null,
    pushConfig: {enabled: false, vapidKey: null},
    dailyNoteOpens: 0,
    pushPromptDismissed: false,
    pushOptedIn: false,
    dailyStatus: null,
    dailyNoteLoading: false,
    dailyMoodSaving: false,
    askState: null,
    askCurrentRecord: null,
    askQuotaExceeded: false,
    askQuotaMessage: null,
    askLastCached: false,
  });

  const toastTimerRef = useRef<number | null>(null);
  const moodTimerRef = useRef<number | null>(null);
  const payTimersRef = useRef<number[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getOnboarding(),
      api.getPaymentItems(),
      api.getPaymentsConfig(),
      api.getPushConfig().catch(() => ({enabled: false, vapidKey: null})),
    ])
      .then(([onboarding, paymentCatalog, paymentsConfig, pushConfig]) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          onboarding,
          paymentCatalog: paymentCatalog.items,
          paymentsConfig,
          pushConfig,
        }));
      })
      .catch(() => {
        // Keep defaults if offline before first load
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      if (!user) {
        setState((prev) => ({
          ...prev,
          authReady: true,
          uid: null,
          phone: null,
          hasConsent: false,
          consentAcceptedAt: null,
          onboardingCompleted: false,
          name: '',
          dob: '',
          tob: '',
          timeConfidence: 'exact',
          pob: '',
          birthPlace: null,
          sit: 'career',
          ctx: cloneDefaultContext(),
          note: '',
          overlay: null,
          paid: false,
          entitlement: null,
          pack: null,
          packGenerating: false,
          packError: null,
          chart: null,
          chartLoading: false,
          summary: null,
          summaryLoading: false,
          summaryError: null,
          callRequest: null,
          dailyNoteOpens: 0,
          pushPromptDismissed: false,
          pushOptedIn: false,
          dailyStatus: null,
          dailyNoteLoading: false,
          dailyMoodSaving: false,
          askState: null,
          askCurrentRecord: null,
          askQuotaExceeded: false,
          askQuotaMessage: null,
          askLastCached: false,
          today: {stage: 2, mood: null, done: false},
          fit: null,
          screen: prev.screen === 'phone' ? 'phone' : 'welcome',
        }));
        return;
      }

      const phone = user.phoneNumber ?? '';
      void seedCitiesCollectionIfAdmin().catch(() => {});

      const initialOpens = getDailyNoteOpenCount(user.uid);
      const initialDismissed = isPushPromptDismissed(user.uid);
      const initialPermGranted = getNotificationPermission() === 'granted';

      try {
        const profile = await fetchUserProfile(user.uid);
        if (!active) return;

        if (profile) {
          setState((prev) => ({
            ...hydrateFromFirestoreProfile(prev, profile, profile.onboardingCompleted),
            dailyNoteOpens: initialOpens,
            pushPromptDismissed: initialDismissed,
            pushOptedIn: initialPermGranted,
          }));
        } else {
          setState((prev) => ({
            ...prev,
            authReady: true,
            uid: user.uid,
            phone,
            hasConsent: false,
            consentAcceptedAt: null,
            onboardingCompleted: false,
            dailyNoteOpens: initialOpens,
            pushPromptDismissed: initialDismissed,
            pushOptedIn: initialPermGranted,
            screen: 'consent',
            overlay: null,
          }));
        }
      } catch {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          authReady: true,
          uid: user.uid,
          phone,
          dailyNoteOpens: initialOpens,
          pushPromptDismissed: initialDismissed,
          pushOptedIn: initialPermGranted,
          screen: prev.hasConsent ? 'about' : 'consent',
        }));
      }

      // Hydrate user's entitlement, latest Clarity Pack, Call request, Daily Note status, and Ask state
      try {
        const idToken = await user.getIdToken();
        const [entRes, packRes, callRes, dailyRes, askRes] = await Promise.all([
          api.getEntitlement(idToken).catch(() => ({entitlement: null})),
          api.getLatestPack(idToken).catch(() => ({pack: null})),
          api.getLatestCallRequest(idToken).catch(() => ({callRequest: null})),
          api.getDailyStatus(idToken).catch(() => null),
          api.getAskState('career', idToken).catch(() => null),
        ]);
        if (!active) return;
        setState((prev) => {
          const todayRead = Boolean(dailyRes?.todayNote?.readAt);
          const unlockedTiming = Boolean(dailyRes?.timingCheckUnlocked);
          return {
            ...prev,
            entitlement: entRes.entitlement,
            pack: packRes.pack,
            callRequest: callRes.callRequest,
            paid: Boolean(entRes.entitlement?.clarityPack || packRes.pack || prev.paid),
            dailyStatus: dailyRes ?? prev.dailyStatus,
            streak: dailyRes ? dailyRes.streak : prev.streak,
            today: {
              ...prev.today,
              done: todayRead,
            },
            owned: unlockedTiming ? {...prev.owned, timing: true} : prev.owned,
            askState: askRes ?? prev.askState,
            askCurrentRecord: askRes?.history?.[0] ?? prev.askCurrentRecord,
            askQuotaExceeded: Boolean(askRes?.freeUsedToday),
            ask: {
              ...prev.ask,
              used: Boolean(askRes?.freeUsedToday),
            },
          };
        });
      } catch {
        // Non-fatal
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const generateUserSummary = useCallback(
    async (forceRegenerate = false): Promise<FreeSummaryRecord | null> => {
      const user = auth.currentUser;
      if (!state.uid || !user || !state.dob || !state.birthPlace) {
        return null;
      }
      if (state.timeConfidence !== 'unknown' && !/^([01]\d|2[0-3]):([0-5]\d)$/.test(state.tob)) {
        return null;
      }

      setState((prev) => ({
        ...prev,
        chartLoading: true,
        summaryLoading: true,
        summaryError: null,
      }));

      try {
        const idToken = await user.getIdToken();
        const res = await api.generateSummary(
          {
            birthDate: state.dob,
            birthTime: state.timeConfidence === 'unknown' ? null : state.tob,
            timeConfidence: state.timeConfidence,
            lat: state.birthPlace.lat,
            lng: state.birthPlace.lng,
            situation: state.sit,
            contextAnswers: state.ctx[state.sit],
            note: state.note,
            forceRegenerate,
          },
          idToken
        );

        setState((prev) => ({
          ...prev,
          chart: res.chart,
          chartLoading: false,
          summary: res.summary,
          summaryLoading: false,
          summaryError: null,
        }));
        return res.summary;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to prepare your summary.';
        setState((prev) => ({
          ...prev,
          chartLoading: false,
          summaryLoading: false,
          summaryError: msg,
        }));
        return null;
      }
    },
    [
      state.uid,
      state.dob,
      state.tob,
      state.timeConfidence,
      state.birthPlace,
      state.sit,
      state.ctx,
      state.note,
    ]
  );

  // Returning users landing on 'app' automatically hydrate their chart & validated summary
  useEffect(() => {
    const user = auth.currentUser;
    if (!state.uid || !user || !state.dob || !state.birthPlace) {
      return;
    }
    if (state.screen !== 'app' || !state.onboardingCompleted) {
      return;
    }
    if (state.timeConfidence !== 'unknown' && !/^([01]\d|2[0-3]):([0-5]\d)$/.test(state.tob)) {
      return;
    }

    let active = true;
    setState((prev) => ({...prev, chartLoading: true, summaryLoading: true}));

    user
      .getIdToken()
      .then((idToken) =>
        api.generateSummary(
          {
            birthDate: state.dob,
            birthTime: state.timeConfidence === 'unknown' ? null : state.tob,
            timeConfidence: state.timeConfidence,
            lat: state.birthPlace!.lat,
            lng: state.birthPlace!.lng,
            situation: state.sit,
            contextAnswers: state.ctx[state.sit],
            note: state.note,
            forceRegenerate: false,
          },
          idToken
        )
      )
      .then((res) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          chart: res.chart,
          chartLoading: false,
          summary: res.summary,
          summaryLoading: false,
          summaryError: null,
        }));
      })
      .catch(() => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          chartLoading: false,
          summaryLoading: false,
        }));
      });

    return () => {
      active = false;
    };
  }, [
    state.uid,
    state.dob,
    state.tob,
    state.timeConfidence,
    state.birthPlace?.lat,
    state.birthPlace?.lng,
    state.sit,
    state.ctx[state.sit].join(','),
    state.note,
    state.onboardingCompleted,
    state.screen,
  ]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
      payTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setState((prev) => ({...prev, toastMessage: message, toastVisible: true}));
    toastTimerRef.current = window.setTimeout(() => {
      setState((prev) => ({...prev, toastVisible: false}));
    }, 3200);
  }, []);

  const goScreen = useCallback((screen: ScreenId) => {
    setState((prev) => ({...prev, screen, overlay: null}));
  }, []);

  const setTab = useCallback((tab: TabId) => {
    setState((prev) => ({...prev, tab, overlay: null}));
  }, []);

  const openOverlay = useCallback((overlay: OverlayId) => {
    setState((prev) => ({...prev, overlay}));
  }, []);

  const closeOverlay = useCallback(() => {
    setState((prev) => ({...prev, overlay: null}));
  }, []);

  const openTodayNote = useCallback(() => {
    setState((prev) => {
      const nextCount = incrementDailyNoteOpenCount(prev.uid);
      return {
        ...prev,
        overlay: 'today',
        dailyNoteOpens: nextCount,
        dailyNoteLoading: true,
        today: {...prev.today, stage: 2},
      };
    });

    const user = auth.currentUser;
    if (!user) {
      setState((prev) => ({...prev, dailyNoteLoading: false}));
      return;
    }

    const chartInput =
      state.dob && state.birthPlace
        ? {
            birthDate: state.dob,
            birthTime: state.timeConfidence === 'unknown' ? null : state.tob,
            timeConfidence: state.timeConfidence,
            lat: state.birthPlace.lat,
            lng: state.birthPlace.lng,
          }
        : undefined;

    user
      .getIdToken()
      .then((idToken) =>
        api.openDailyNote(
          {
            situation: state.sit,
            contextAnswers: state.ctx[state.sit],
            chartInput,
          },
          idToken
        )
      )
      .then((res) => {
        setState((prev) => ({
          ...prev,
          dailyStatus: res.status,
          dailyNoteLoading: false,
          streak: res.status.streak,
          today: {...prev.today, done: true, stage: 2},
          owned: res.status.timingCheckUnlocked ? {...prev.owned, timing: true} : prev.owned,
        }));
      })
      .catch(() => {
        setState((prev) => ({...prev, dailyNoteLoading: false}));
      });
  }, [state.dob, state.tob, state.timeConfidence, state.birthPlace, state.sit, state.ctx]);

  const selectMood = useCallback((mood: number) => {
    if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    setState((prev) => ({
      ...prev,
      today: {...prev.today, mood},
    }));
  }, []);

  const submitDailyMood = useCallback(
    async (mood: MoodLabel) => {
      const user = auth.currentUser;
      if (!user) {
        setState((prev) => ({...prev, today: {...prev.today, done: true, stage: 3}}));
        return;
      }

      setState((prev) => ({...prev, dailyMoodSaving: true}));
      try {
        const idToken = await user.getIdToken();
        const res = await api.saveDailyMood(mood, idToken);
        setState((prev) => ({
          ...prev,
          dailyStatus: res.status,
          dailyMoodSaving: false,
          streak: res.status.streak,
          today: {...prev.today, done: true, stage: 3},
          owned: res.status.timingCheckUnlocked ? {...prev.owned, timing: true} : prev.owned,
        }));
        showToast(`Saved: feeling ${mood.toLowerCase()} today.`);
      } catch {
        setState((prev) => ({...prev, dailyMoodSaving: false}));
        showToast('Could not save your mood right now.');
      }
    },
    [showToast]
  );

  const revealTodayCard = useCallback(() => {
    setState((prev) => ({...prev, today: {...prev.today, stage: 2}}));
  }, []);

  const completeTodayNote = useCallback(() => {
    setState((prev) => ({...prev, today: {...prev.today, done: true, stage: 3}}));
  }, []);

  const closeTodayNote = useCallback(() => {
    setState((prev) => ({...prev, overlay: null}));
  }, []);

  const setName = useCallback((name: string) => {
    setState((prev) => ({...prev, name}));
  }, []);

  const setDob = useCallback((dob: string) => {
    setState((prev) => ({...prev, dob}));
  }, []);

  const setTob = useCallback((tob: string) => {
    setState((prev) => ({...prev, tob}));
  }, []);

  const setTimeConfidence = useCallback((timeConfidence: TimeConfidence) => {
    setState((prev) => ({
      ...prev,
      timeConfidence,
      tob: timeConfidence === 'unknown' ? '' : prev.tob,
    }));
  }, []);

  const setPob = useCallback((pob: string) => {
    setState((prev) => ({
      ...prev,
      pob,
      birthPlace:
        prev.birthPlace && formatBirthPlaceDisplay(prev.birthPlace) === pob
          ? prev.birthPlace
          : null,
    }));
  }, []);

  const setBirthPlace = useCallback((birthPlace: BirthPlace | null) => {
    setState((prev) => ({
      ...prev,
      birthPlace,
      pob: birthPlace ? formatBirthPlaceDisplay(birthPlace) : prev.pob,
    }));
  }, []);

  const setSituation = useCallback((sit: SituationKey) => {
    setState((prev) => ({...prev, sit}));
  }, []);

  const setContextOption = useCallback((qIndex: number, optionIndex: number) => {
    setState((prev) => {
      const nextSitCtx = prev.ctx[prev.sit].slice();
      nextSitCtx[qIndex] = optionIndex;
      return {
        ...prev,
        ctx: {...prev.ctx, [prev.sit]: nextSitCtx},
      };
    });
  }, []);

  const setNote = useCallback((note: string) => {
    setState((prev) => ({...prev, note}));
  }, []);

  const setRange = useCallback((range: RangeKey) => {
    setState((prev) => ({...prev, range}));
  }, []);

  const setFit = useCallback(
    (fit: 'yes' | 'no' | 'sent') => {
      setState((prev) => ({...prev, fit}));
      if (fit === 'sent') {
        showToast('Sent to your guide. Your reading will be adjusted.');
      }
    },
    [showToast]
  );

  const submitFitFeedback = useCallback(
    async (fit: 'yes' | 'no', comment = '', fitLineOverride?: string) => {
      const nextUiState: 'yes' | 'sent' = fit === 'yes' ? 'yes' : 'sent';
      setState((prev) => ({...prev, fit: nextUiState}));
      if (nextUiState === 'sent') {
        showToast('Sent to your guide. Your reading will be adjusted.');
      }

      const user = auth.currentUser;
      if (!user) return;

      const sitQuestions = state.onboarding?.contextQuestions?.[state.sit];
      const selectedIdx = state.ctx[state.sit]?.[0] ?? 0;
      const derivedStatus =
        state.summary?.userStatus ||
        sitQuestions?.[0]?.options?.[selectedIdx]?.label ||
        '';

      const payload = {
        situation: state.sit,
        userStatus: derivedStatus.slice(0, 80),
        fit,
        comment: comment.trim().slice(0, 400),
        fitLine: (fitLineOverride || state.summary?.fitLine || '').slice(0, 400),
        summaryHeadline: (state.summary?.headline || '').slice(0, 180),
      };

      try {
        const idToken = await user.getIdToken();
        const res = await api.submitFeedback(payload, idToken);

        // If preview Admin SDK lacks IAM, persist directly from owner client SDK to feedback/{id}
        if (!res.persistedToFirestore) {
          const feedbackId = res.id || `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          await setDoc(doc(db, 'feedback', feedbackId), {
            uid: user.uid,
            ...payload,
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Fallback direct Firestore write for authenticated owner
        try {
          const feedbackId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          await setDoc(doc(db, 'feedback', feedbackId), {
            uid: user.uid,
            ...payload,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking for UX
        }
      }
    },
    [state.sit, state.ctx, state.onboarding, state.summary, showToast]
  );

  const toggleStep = useCallback((index: number) => {
    setState((prev) => {
      const next: [boolean, boolean, boolean] = [...prev.steps] as [boolean, boolean, boolean];
      next[index] = !next[index];
      return {...prev, steps: next};
    });
  }, []);

  const togglePractice = useCallback((index: number) => {
    setState((prev) => ({
      ...prev,
      practice: index + 1 === prev.practice ? index : index + 1,
    }));
  }, []);

  const setSlot = useCallback((slotIndex: number) => {
    setState((prev) => ({...prev, slot: slotIndex}));
  }, []);

  const sendChatReply = useCallback((message: string) => {
    setState((prev) => ({...prev, chat: [message]}));
  }, []);

  const completeCall = useCallback(() => {
    setState((prev) => ({
      ...prev,
      overlay: null,
      callDone: true,
      tab: 'guide',
    }));
    showToast('Call complete. Your next step is saved.');
  }, [showToast]);

  const openEditContext = useCallback(() => {
    setState((prev) => ({...prev, overlay: null, screen: 'context'}));
  }, []);

  const submitConsent = useCallback(async () => {
    const user = auth.currentUser;
    if (!user || !user.phoneNumber) {
      throw new Error('Please sign in with your phone number first.');
    }
    const profile = await saveUserConsent(user.uid, user.phoneNumber);
    setState((prev) => ({
      ...prev,
      uid: profile.uid,
      phone: profile.phone,
      hasConsent: true,
      consentAcceptedAt: profile.consent.acceptedAt,
      screen: profile.onboardingCompleted ? 'app' : 'about',
      tab: profile.onboardingCompleted ? 'home' : prev.tab,
    }));
  }, []);

  const completeOnboarding = useCallback(async (): Promise<
    {ok: true} | {ok: false; error: string}
  > => {
    const user = auth.currentUser;
    if (!user) {
      return {ok: false, error: 'Please sign in to save your profile.'};
    }

    const validation = validateProfileFields({
      name: state.name,
      birthDate: state.dob,
      birthTime: state.timeConfidence === 'unknown' ? null : state.tob,
      timeConfidence: state.timeConfidence,
      birthPlace: state.birthPlace,
      situation: state.sit,
      contextAnswers: state.ctx[state.sit],
      note: state.note,
    });

    if (!validation.ok) {
      return {ok: false, error: validation.error};
    }

    const saved = await saveOnboardingProfile(user.uid, validation.data);
    setState((prev) => ({
      ...hydrateFromFirestoreProfile(prev, saved, false),
      summary: null,
      fit: null,
      screen: 'prep',
      overlay: null,
    }));
    return {ok: true};
  }, [
    state.name,
    state.dob,
    state.tob,
    state.timeConfidence,
    state.birthPlace,
    state.sit,
    state.ctx,
    state.note,
  ]);

  const saveProfileEdits = useCallback(
    async (
      input: ProfileValidationInput
    ): Promise<{ok: true} | {ok: false; error: string}> => {
      const user = auth.currentUser;
      if (!user) {
        return {ok: false, error: 'Please sign in to save changes.'};
      }

      const validation = validateProfileFields(input);
      if (!validation.ok) {
        return {ok: false, error: validation.error};
      }

      const saved = await updateUserProfile(user.uid, validation.data);
      setState((prev) => ({
        ...hydrateFromFirestoreProfile(prev, saved, true),
        summary: null,
        fit: null,
        overlay: prev.overlay,
      }));
      showToast('Profile details saved.');
      return {ok: true};
    },
    [showToast]
  );

  const deleteAccountAndData = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      await api.deleteAllAccountData(idToken);
    } catch {
      // Best-effort server cleanup across all collections before deleting client user profile & signing out
    }
    await deleteAllUserData(user.uid);
    setState((prev) => ({
      ...prev,
      uid: null,
      phone: null,
      hasConsent: false,
      consentAcceptedAt: null,
      onboardingCompleted: false,
      name: '',
      dob: '',
      tob: '',
      timeConfidence: 'exact',
      pob: '',
      birthPlace: null,
      sit: 'career',
      ctx: cloneDefaultContext(),
      note: '',
      paid: false,
      entitlement: null,
      pack: null,
      packGenerating: false,
      packError: null,
      callRequest: null,
      dailyStatus: null,
      askState: null,
      askCurrentRecord: null,
      askQuotaExceeded: false,
      askQuotaMessage: null,
      askLastCached: false,
      today: {stage: 2, mood: null, done: false},
      streak: 0,
      overlay: null,
      chart: null,
      chartLoading: false,
      summary: null,
      summaryLoading: false,
      summaryError: null,
      fit: null,
      screen: 'welcome',
      tab: 'home',
    }));
    showToast('Your account and data have been deleted.');
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out.');
  }, [showToast]);

  const openPay = useCallback((item: PayItemKey) => {
    setState((prev) => ({...prev, pay: {item, stage: 'pick', method: 0}}));
  }, []);

  const cancelPay = useCallback(() => {
    payTimersRef.current.forEach((id) => window.clearTimeout(id));
    payTimersRef.current = [];
    setState((prev) => ({...prev, pay: null}));
  }, []);

  const setPayMethod = useCallback((method: number) => {
    setState((prev) => (prev.pay ? {...prev, pay: {...prev.pay, method}} : prev));
  }, []);

  const applyPaidOutcome = useCallback(
    (item: PayItemKey, currentSlot: number, catalog: PaymentCatalogResponse['items'] | null) => {
      switch (item) {
        case 'plan':
          setState((prev) => ({...prev, paid: true, tab: 'plan', pay: null}));
          showToast('Plan unlocked. Your guide has reviewed it.');
          break;
        case 'guide':
          setState((prev) => ({...prev, booked: true, pay: null}));
          showToast(`Booked for ${SLOTS[currentSlot] || SLOTS[0]}.`);
          break;
        case 'circle':
          setState((prev) => ({
            ...prev,
            member: true,
            callDone: true,
            paid: true,
            tab: 'home',
            overlay: null,
            pay: null,
          }));
          showToast('Welcome to Guide Circle.');
          break;
        case 'asks':
          setState((prev) => ({
            ...prev,
            ask: {...prev.ask, extra: 5},
            tab: 'ask',
            pay: null,
          }));
          showToast('5 questions added.');
          break;
        case 'session':
          setState((prev) => ({...prev, sessionBooked: true, pay: null}));
          showToast('Decision Session booked. Your guide will confirm the time.');
          break;
        default: {
          const reportKey = item as ReportKey;
          const label = catalog?.[item]?.label || 'Report';
          setState((prev) => ({
            ...prev,
            owned: {...prev.owned, [reportKey]: true},
            pay: null,
          }));
          showToast(`${label} added. Ready within a day.`);
          break;
        }
      }
    },
    [showToast]
  );

  const confirmPay = useCallback(() => {
    if (!state.pay) return;
    const {item, method} = state.pay;
    const currentSlot = state.slot;
    const catalog = state.paymentCatalog;

    setState((prev) => (prev.pay ? {...prev, pay: {...prev.pay, stage: 'wait'}} : prev));

    api.confirmPayment(item, method).catch(() => {
      // Mock fallback still completes smoothly
    });

    const t1 = window.setTimeout(() => {
      setState((prev) => (prev.pay ? {...prev, pay: {...prev.pay, stage: 'done'}} : prev));
      const t2 = window.setTimeout(() => {
        applyPaidOutcome(item, currentSlot, catalog);
      }, 1100);
      payTimersRef.current.push(t2);
    }, 900);
    payTimersRef.current.push(t1);
  }, [state.pay, state.slot, state.paymentCatalog, applyPaidOutcome]);

  const generateUserClarityPack = useCallback(async (): Promise<ClarityPackRecord | null> => {
    const user = auth.currentUser;
    if (!user || !state.dob || !state.birthPlace) {
      setState((prev) => ({
        ...prev,
        packGenerating: false,
        packError: 'Please complete your birth details in Profile first.',
      }));
      return null;
    }

    setState((prev) => ({
      ...prev,
      packGenerating: true,
      packError: null,
    }));

    try {
      const idToken = await user.getIdToken();
      const res = await api.generateClarityPack(
        {
          birthDate: state.dob,
          birthTime: state.timeConfidence === 'unknown' ? null : state.tob,
          timeConfidence: state.timeConfidence,
          lat: state.birthPlace.lat,
          lng: state.birthPlace.lng,
          situation: state.sit,
          contextAnswers: state.ctx[state.sit],
          note: state.note,
          userName: state.name,
        },
        idToken
      );

      setState((prev) => ({
        ...prev,
        pack: res.pack,
        packGenerating: false,
        packError: null,
        paid: true,
      }));
      return res.pack;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to prepare your Clarity Pack.';
      setState((prev) => ({
        ...prev,
        packGenerating: false,
        packError: msg,
      }));
      return null;
    }
  }, [
    state.dob,
    state.tob,
    state.timeConfidence,
    state.birthPlace,
    state.sit,
    state.ctx,
    state.note,
    state.name,
  ]);

  const unlockWithTestMode = useCallback(
    async (
      product: ClarityProductKey
    ): Promise<{ok: true} | {ok: false; error: string}> => {
      const user = auth.currentUser;
      if (!user) {
        return {ok: false, error: 'Please sign in first to unlock.'};
      }

      try {
        const idToken = await user.getIdToken();
        const unlockRes = await api.testUnlockOrder(product, idToken);

        if (product === 'guide_call') {
          setState((prev) => ({
            ...prev,
            entitlement: unlockRes.entitlement,
            pay: null,
            tab: 'guide',
          }));
          showToast('Guide call unlocked. Choose your preferred times below.');
          return {ok: true};
        }

        setState((prev) => ({
          ...prev,
          entitlement: unlockRes.entitlement,
          paid: true,
          pay: null,
          tab: 'plan',
          packGenerating: true,
          packError: null,
        }));
        showToast('Test mode unlocked. Preparing your Clarity Pack…');

        // Trigger server-only Clarity Pack pipeline immediately
        await generateUserClarityPack();
        return {ok: true};
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Test unlock failed.';
        return {ok: false, error: msg};
      }
    },
    [generateUserClarityPack, showToast]
  );

  const refreshUserPack = useCallback(async (): Promise<ClarityPackRecord | null> => {
    const user = auth.currentUser;
    if (!user) return null;
    try {
      const idToken = await user.getIdToken();
      const res = await api.getLatestPack(idToken);
      setState((prev) => ({
        ...prev,
        pack: res.pack,
        paid: Boolean(res.pack || prev.entitlement?.clarityPack || prev.paid),
      }));
      return res.pack;
    } catch {
      return null;
    }
  }, []);

  const submitCallRequest = useCallback(
    async (payload: {
      windows: CallTimeWindow[];
      language: CallLanguage;
      question: string;
    }): Promise<{ok: true; callRequest: CallRequestRecord} | {ok: false; error: string}> => {
      const user = auth.currentUser;
      if (!user) {
        return {ok: false, error: 'Please sign in first to request a call.'};
      }
      try {
        const idToken = await user.getIdToken();
        const res = await api.createCallRequest(
          {
            packId: state.pack?.id ?? null,
            userName: state.name,
            windows: payload.windows,
            language: payload.language,
            question: payload.question,
          },
          idToken
        );

        // Mirror to owner Firestore if Admin SDK in preview lacks write IAM
        if (!res.persistedToFirestore) {
          await setDoc(doc(db, 'callRequests', res.callRequest.id), res.callRequest).catch(() => {});
        }

        setState((prev) => ({
          ...prev,
          callRequest: res.callRequest,
          booked: true,
        }));
        showToast('Call request sent. Your guide will confirm a time soon.');
        return {ok: true, callRequest: res.callRequest};
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to send call request.';
        return {ok: false, error: msg};
      }
    },
    [state.pack?.id, state.name, showToast]
  );

  const refreshCallRequest = useCallback(async (): Promise<CallRequestRecord | null> => {
    const user = auth.currentUser;
    if (!user) return null;
    try {
      const idToken = await user.getIdToken();
      const res = await api.getLatestCallRequest(idToken);
      setState((prev) => ({...prev, callRequest: res.callRequest}));
      return res.callRequest;
    } catch {
      return null;
    }
  }, []);

  const enableDailyPushNotifications = useCallback(async (): Promise<
    {ok: true} | {ok: false; error: string}
  > => {
    const user = auth.currentUser;
    if (!user || !state.pushConfig.enabled || !state.pushConfig.vapidKey) {
      return {ok: false, error: 'Notifications are not configured yet.'};
    }
    const idToken = await user.getIdToken();
    const res = await enableDailyNotePush(user.uid, state.pushConfig.vapidKey, idToken);
    if (res.ok) {
      setState((prev) => ({...prev, pushOptedIn: true, pushPromptDismissed: true}));
      showToast('Daily 8:00 AM note reminders enabled.');
      return {ok: true};
    }
    return res;
  }, [state.pushConfig.enabled, state.pushConfig.vapidKey, showToast]);

  const dismissDailyPushPrompt = useCallback(() => {
    dismissPushPrompt(state.uid);
    setState((prev) => ({...prev, pushPromptDismissed: true}));
  }, [state.uid]);

  const toggleClarityPackStep = useCallback(
    async (stepIndex: number) => {
      const currentPack = state.pack;
      const user = auth.currentUser;
      if (!currentPack || currentPack.status !== 'released' || !user) return;
      if (stepIndex < 0 || stepIndex > 4) return;

      const nextDone = !currentPack.stepCompletions[stepIndex];
      const nextCompletions = [...currentPack.stepCompletions] as [
        boolean,
        boolean,
        boolean,
        boolean,
        boolean,
      ];
      nextCompletions[stepIndex] = nextDone;

      const optimisticPack: ClarityPackRecord = {
        ...currentPack,
        stepCompletions: nextCompletions,
        plan: {
          ...currentPack.plan,
          sevenDayPlan: currentPack.plan.sevenDayPlan.map((step, idx) =>
            idx === stepIndex ? {...step, done: nextDone} : step
          ) as ClarityPackRecord['plan']['sevenDayPlan'],
        },
      };

      setState((prev) => ({...prev, pack: optimisticPack}));

      try {
        const idToken = await user.getIdToken();
        const res = await api.togglePackStep(currentPack.id, stepIndex, nextDone, idToken);
        setState((prev) => ({...prev, pack: res.pack}));

        if (!res.persistedToFirestore) {
          // Persist directly via client Firestore SDK under owner-only released-pack rule
          await updateDoc(doc(db, 'packs', currentPack.id), {
            stepCompletions: nextCompletions,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      } catch {
        // Fallback direct owner Firestore update
        await updateDoc(doc(db, 'packs', currentPack.id), {
          stepCompletions: nextCompletions,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [state.pack]
  );

  const refreshAskState = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      const res = await api.getAskState(state.sit, idToken);
      setState((prev) => ({
        ...prev,
        askState: res,
        askQuotaExceeded: res.freeUsedToday,
        ask: {...prev.ask, used: res.freeUsedToday},
      }));
    } catch {
      // Non-fatal
    }
  }, [state.sit]);

  const selectAskHistoryItem = useCallback((record: AskRecord) => {
    setState((prev) => ({
      ...prev,
      askCurrentRecord: record,
      askLastCached: false,
    }));
  }, []);

  const askQuestion = useCallback(
    async (question: string, suggestionIndex: number) => {
      const trimmed = question.trim();
      if (!trimmed) {
        showToast('Type a question, or tap one below.');
        return;
      }
      if (trimmed.length > 280) {
        showToast('Please keep your question under 280 characters.');
        return;
      }

      const sit = state.sit;
      const ctx = state.ctx[sit];
      const user = auth.currentUser;

      if (user) {
        setState((prev) => ({
          ...prev,
          ask: {...prev.ask, thinking: true},
          askQuotaMessage: null,
        }));

        const chartInput =
          state.dob && state.birthPlace
            ? {
                birthDate: state.dob,
                birthTime: state.timeConfidence === 'unknown' ? null : state.tob,
                timeConfidence: state.timeConfidence,
                lat: state.birthPlace.lat,
                lng: state.birthPlace.lng,
              }
            : undefined;

        try {
          const idToken = await user.getIdToken();
          const res = await api.submitAskQuestion(
            {
              question: trimmed,
              situation: sit,
              contextAnswers: ctx,
              chartInput,
              note: state.note,
            },
            idToken
          );

          if (res.quotaExceeded) {
            setState((prev) => ({
              ...prev,
              ask: {...prev.ask, thinking: false, used: true},
              askState: res.state,
              askQuotaExceeded: true,
              askQuotaMessage: res.message || 'Your free question resets tomorrow',
            }));
            showToast(res.message || 'Your free question resets tomorrow');
            return;
          }

          setState((prev) => ({
            ...prev,
            ask: {
              ...prev.ask,
              thinking: false,
              used: res.state.freeUsedToday,
            },
            askState: res.state,
            askCurrentRecord: res.ask,
            askLastCached: res.cached,
            askQuotaExceeded: res.state.freeUsedToday,
            askQuotaMessage: null,
          }));
          if (res.cached) {
            showToast('Showing your saved answer from today.');
          }
        } catch (err) {
          setState((prev) => ({
            ...prev,
            ask: {...prev.ask, thinking: false},
          }));
          const msg = err instanceof Error ? err.message : 'Could not fetch your answer right now.';
          showToast(msg);
        }
        return;
      }

      // Guest fallback (unauthenticated preview)
      if (state.ask.used && state.ask.extra < 1) {
        openPay('asks');
        return;
      }

      setState((prev) => ({
        ...prev,
        ask: {
          ...prev.ask,
          used: true,
          extra: prev.ask.used ? Math.max(0, prev.ask.extra - 1) : prev.ask.extra,
          thinking: true,
          hist: [...prev.ask.hist, trimmed],
        },
      }));

      try {
        const answer = await api.postAsk({
          situation: sit,
          ctx,
          question: trimmed,
          suggestionIndex,
        });
        setState((prev) => ({
          ...prev,
          ask: {...prev.ask, thinking: false, cur: answer},
        }));
      } catch {
        setState((prev) => ({
          ...prev,
          ask: {...prev.ask, thinking: false},
        }));
        showToast('Could not fetch your answer right now.');
      }
    },
    [
      state.ask.used,
      state.ask.extra,
      state.sit,
      state.ctx,
      state.dob,
      state.tob,
      state.timeConfidence,
      state.birthPlace,
      state.note,
      openPay,
      showToast,
    ]
  );

  const trimmedName = state.name.trim() || 'Friend';
  const initials = trimmedName.slice(0, 1).toUpperCase();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const currentStreak = state.dailyStatus ? state.dailyStatus.streak : state.today.done ? 1 : 0;
  const shouldShowPushOptIn = Boolean(
    state.pushConfig.enabled &&
      state.pushConfig.vapidKey &&
      state.dailyNoteOpens >= 2 &&
      !state.pushOptedIn &&
      !state.pushPromptDismissed
  );

  return (
    <AppStoreContext.Provider
      value={{
        state,
        initials,
        greeting,
        currentStreak,
        shouldShowPushOptIn,
        goScreen,
        setTab,
        openOverlay,
        closeOverlay,
        openTodayNote,
        selectMood,
        submitDailyMood,
        revealTodayCard,
        completeTodayNote,
        closeTodayNote,
        setName,
        setDob,
        setTob,
        setTimeConfidence,
        setPob,
        setBirthPlace,
        setSituation,
        setContextOption,
        setNote,
        setRange,
        setFit,
        submitFitFeedback,
        generateUserSummary,
        toggleStep,
        togglePractice,
        setSlot,
        sendChatReply,
        completeCall,
        openEditContext,
        askQuestion,
        selectAskHistoryItem,
        refreshAskState,
        openPay,
        cancelPay,
        setPayMethod,
        confirmPay,
        unlockWithTestMode,
        generateUserClarityPack,
        refreshUserPack,
        toggleClarityPackStep,
        submitCallRequest,
        refreshCallRequest,
        enableDailyPushNotifications,
        dismissDailyPushPrompt,
        showToast,
        submitConsent,
        completeOnboarding,
        saveProfileEdits,
        deleteAccountAndData,
        signOutUser,
      }}
    >
      {children}
    </AppStoreContext.Provider>
  );
};

export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) {
    throw new Error('useAppStore must be used within AppStoreProvider');
  }
  return ctx;
}
