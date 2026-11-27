import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {onAuthStateChanged, signOut} from 'firebase/auth';
import {api} from '../lib/api';
import {auth} from '../lib/firebase';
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
import type {
  AskState,
  BirthPlace,
  FirestoreUserProfile,
  OnboardingApiResponse,
  OverlayId,
  PayItemKey,
  PaymentCatalogResponse,
  PaymentState,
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
}

interface AppStoreValue {
  state: AppState;
  initials: string;
  greeting: string;
  currentStreak: number;
  goScreen: (screen: ScreenId) => void;
  setTab: (tab: TabId) => void;
  openOverlay: (overlay: OverlayId) => void;
  closeOverlay: () => void;
  openTodayNote: () => void;
  selectMood: (mood: number) => void;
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
  toggleStep: (index: number) => void;
  togglePractice: (index: number) => void;
  setSlot: (slotIndex: number) => void;
  sendChatReply: (message: string) => void;
  completeCall: () => void;
  openEditContext: () => void;
  askQuestion: (question: string, suggestionIndex: number) => Promise<void>;
  openPay: (item: PayItemKey) => void;
  cancelPay: () => void;
  setPayMethod: (method: number) => void;
  confirmPay: () => void;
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
    streak: 4,
    range: 'today',
    ask: {
      cur: null,
      thinking: false,
      used: false,
      extra: 0,
      hist: [],
    },
    today: {
      stage: 0,
      mood: null,
      done: false,
    },
    chat: null,
    toastMessage: null,
    toastVisible: false,
    onboarding: null,
    paymentCatalog: null,
  });

  const toastTimerRef = useRef<number | null>(null);
  const moodTimerRef = useRef<number | null>(null);
  const payTimersRef = useRef<number[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([api.getOnboarding(), api.getPaymentItems()])
      .then(([onboarding, paymentCatalog]) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          onboarding,
          paymentCatalog: paymentCatalog.items,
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
          screen: prev.screen === 'phone' ? 'phone' : 'welcome',
        }));
        return;
      }

      const phone = user.phoneNumber ?? '';
      void seedCitiesCollectionIfAdmin().catch(() => {});

      try {
        const profile = await fetchUserProfile(user.uid);
        if (!active) return;

        if (profile) {
          setState((prev) =>
            hydrateFromFirestoreProfile(prev, profile, profile.onboardingCompleted)
          );
        } else {
          setState((prev) => ({
            ...prev,
            authReady: true,
            uid: user.uid,
            phone,
            hasConsent: false,
            consentAcceptedAt: null,
            onboardingCompleted: false,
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
          screen: prev.hasConsent ? 'about' : 'consent',
        }));
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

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
    setState((prev) => ({
      ...prev,
      overlay: 'today',
      today: {...prev.today, stage: prev.today.done ? 2 : 0},
    }));
  }, []);

  const selectMood = useCallback((mood: number) => {
    if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    setState((prev) => ({
      ...prev,
      today: {...prev.today, mood},
    }));
    moodTimerRef.current = window.setTimeout(() => {
      setState((prev) => {
        if (prev.overlay === 'today' && prev.today.stage === 0) {
          return {...prev, today: {...prev.today, stage: 1}};
        }
        return prev;
      });
    }, 350);
  }, []);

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
      screen: 'prep',
      overlay: null,
    }));
    return {ok: true};
  }, [state.name, state.dob, state.tob, state.timeConfidence, state.birthPlace, state.sit, state.ctx, state.note]);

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
      overlay: null,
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

  const askQuestion = useCallback(
    async (question: string, suggestionIndex: number) => {
      const trimmed = question.trim();
      if (!trimmed) {
        showToast('Type a question, or tap one below.');
        return;
      }

      if (state.ask.used && state.ask.extra < 1) {
        openPay('asks');
        return;
      }

      const sit = state.sit;
      const ctx = state.ctx[sit];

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
        const [answer] = await Promise.all([
          api.postAsk({
            situation: sit,
            ctx,
            question: trimmed,
            suggestionIndex,
          }),
          new Promise((resolve) => window.setTimeout(resolve, 1300)),
        ]);

        setState((prev) => ({
          ...prev,
          ask: {
            ...prev.ask,
            thinking: false,
            cur: answer,
          },
        }));
      } catch {
        setState((prev) => ({
          ...prev,
          ask: {...prev.ask, thinking: false},
        }));
        showToast('Could not fetch your answer right now.');
      }
    },
    [state.ask.used, state.ask.extra, state.sit, state.ctx, openPay, showToast]
  );

  const trimmedName = state.name.trim() || 'Friend';
  const initials = trimmedName.slice(0, 1).toUpperCase();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const currentStreak = state.streak + (state.today.done ? 1 : 0);

  return (
    <AppStoreContext.Provider
      value={{
        state,
        initials,
        greeting,
        currentStreak,
        goScreen,
        setTab,
        openOverlay,
        closeOverlay,
        openTodayNote,
        selectMood,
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
        toggleStep,
        togglePractice,
        setSlot,
        sendChatReply,
        completeCall,
        openEditContext,
        askQuestion,
        openPay,
        cancelPay,
        setPayMethod,
        confirmPay,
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
