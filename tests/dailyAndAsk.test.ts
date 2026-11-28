import {beforeEach, describe, expect, it} from 'vitest';
import {classifyAskQuestion, normalizeQuestion} from '../api/ask/classifier.ts';
import {
  QUOTA_EXCEEDED_MESSAGE,
  resetAsksMemoryForTest,
  submitAskQuestion,
  type AskGeminiCaller,
} from '../api/ask/service.ts';
import {
  buildIstWeekDots,
  computeConsecutiveStreak,
  getIstDateString,
} from '../api/daily/ist.ts';
import {
  getDailyStatus,
  openOrGenerateDailyNote,
  resetDailyMemoryForTest,
  saveDailyMood,
  validateDailyNotePayload,
  type DailyNoteGeminiCaller,
} from '../api/daily/service.ts';
import {buildGuideResponse, SAMPLE_PROFILE} from '../api/mockData.ts';
import {scanTextSafety} from '../api/packs/safety.ts';
import {computeChart} from '../api/chart/engine.ts';

const SAMPLE_CHART_INPUT = {
  birthDate: '1994-03-14',
  birthTime: '06:20',
  timeConfidence: 'exact' as const,
  lat: 12.9716,
  lng: 77.5946,
};

describe('Part 0: Jargon purge & guide copy', () => {
  it('replaces Vedic astrologer with Divtara guide and keeps user-facing copy free of astrology systems/jargon', () => {
    const guide = buildGuideResponse('career', 'Ananya');
    expect(guide.guide.role).toBe('Divtara guide · 12 years');

    const userFacingText = [
      guide.guide.role,
      guide.callNote,
      guide.memberIntroMessage,
      SAMPLE_PROFILE.chartSummary,
    ].join(' ');

    expect(userFacingText).not.toMatch(
      /\b(vedic|kp|parashari|jaimini|nakshatra|dasha|ayanamsa|lahiri|whole[- ]sign)\b/i
    );

    const flags = scanTextSafety({
      role: guide.guide.role,
      chartSummary: SAMPLE_PROFILE.chartSummary,
      jargonCheck: 'Your Jaimini and KP ayanamsa chart',
    });
    expect(flags.some((f) => f.category === 'jargon' && f.field === 'jargonCheck')).toBe(true);
    expect(flags.some((f) => f.field === 'role')).toBe(false);
    expect(flags.some((f) => f.field === 'chartSummary')).toBe(false);
  });
});

describe('Step 9: IST day boundaries, streak counting, week dots, Daily Note & Mood', () => {
  beforeEach(() => {
    resetDailyMemoryForTest();
  });

  it('computes exact IST calendar date across the 18:30 UTC (midnight IST) boundary', () => {
    // 2026-11-27 18:29:59 UTC == 2026-11-27 23:59:59 IST
    expect(getIstDateString(new Date('2026-11-27T18:29:59Z'))).toBe('2026-11-27');
    // 2026-11-27 18:30:00 UTC == 2026-11-28 00:00:00 IST
    expect(getIstDateString(new Date('2026-11-27T18:30:00Z'))).toBe('2026-11-28');
  });

  it('counts consecutive IST streak days accurately, resets on gaps, and preserves active streak from yesterday', () => {
    expect(computeConsecutiveStreak([], '2026-11-27')).toBe(0);
    expect(computeConsecutiveStreak(['2026-11-27'], '2026-11-27')).toBe(1);
    expect(
      computeConsecutiveStreak(['2026-11-25', '2026-11-26', '2026-11-27'], '2026-11-27')
    ).toBe(3);

    // Gap on 2026-11-26 resets streak to just today (1)
    expect(
      computeConsecutiveStreak(['2026-11-24', '2026-11-25', '2026-11-27'], '2026-11-27')
    ).toBe(1);

    // Opened yesterday and day before, not yet opened today -> active streak is 2
    expect(computeConsecutiveStreak(['2026-11-25', '2026-11-26'], '2026-11-27')).toBe(2);

    // Missed both today and yesterday -> streak is 0
    expect(computeConsecutiveStreak(['2026-11-24', '2026-11-25'], '2026-11-27')).toBe(0);
  });

  it('builds real Mon-Sun IST week dots for the current IST week', () => {
    // 2026-11-27 is a Friday in IST (week Mon 2026-11-23 .. Sun 2026-11-29)
    const dots = buildIstWeekDots(
      ['2026-11-23', '2026-11-25', '2026-11-27'],
      new Date('2026-11-27T05:00:00Z')
    );
    expect(dots).toHaveLength(7);
    expect(dots.map((d) => d.dateIst)).toEqual([
      '2026-11-23',
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
    ]);
    expect(dots.map((d) => d.opened)).toEqual([true, false, true, false, true, false, false]);
    expect(dots[4].isToday).toBe(true);
    expect(dots[5].isFuture).toBe(true);
  });

  it('caches daily note once per IST day, marks it read, and rejects jargon/unsafe output via fallback', async () => {
    let calls = 0;
    const validCaller: DailyNoteGeminiCaller = async () => {
      calls++;
      return {
        model: 'gemini-3.1-flash-lite',
        payload: {
          title: 'Move gently with one clear priority',
          body: [
            'Today favors steady focus over trying to settle everything before noon.',
            'Keep one short promise to yourself and let the rest wait until tomorrow.',
          ],
          action: 'Write down your top work step in one sentence before checking messages.',
          reflectionQuestion: 'Which single task today would make tonight feel calmer?',
          factIds: ['MOON_SIGN', 'DAILY_MOON_SIGN'],
        },
      };
    };

    const day1 = new Date('2026-11-27T03:00:00Z'); // 08:30 IST
    const first = await openOrGenerateDailyNote(
      {
        uid: 'user_daily_1',
        situation: 'career',
        chartInput: SAMPLE_CHART_INPUT,
        now: day1,
      },
      {geminiCaller: validCaller}
    );

    expect(first.cached).toBe(false);
    expect(first.note.id).toBe('user_daily_1_2026-11-27');
    expect(first.note.source).toBe('gemini');
    expect(first.note.readAt).toBeTruthy();
    expect(first.status.streak).toBe(1);
    expect(calls).toBe(1);

    // Second open same IST day hits cache without calling Gemini again
    const second = await openOrGenerateDailyNote(
      {
        uid: 'user_daily_1',
        situation: 'career',
        chartInput: SAMPLE_CHART_INPUT,
        now: new Date('2026-11-27T18:20:00Z'), // 23:50 IST (same IST day!)
      },
      {geminiCaller: validCaller}
    );
    expect(second.cached).toBe(true);
    expect(second.note.id).toBe(first.note.id);
    expect(calls).toBe(1);

    // Unsafe/jargon model output falls back cleanly to content store row
    const jargonCaller: DailyNoteGeminiCaller = async () => ({
      model: 'gemini-3.1-flash-lite',
      payload: {
        title: 'Your Vedic dasha is cursed today',
        body: ['Your nakshatra guarantees bad luck.', 'Do not leave home.'],
        action: 'Buy a gemstone remedy.',
        reflectionQuestion: 'Why is this happening?',
        factIds: ['MOON_SIGN'],
      },
    });
    const nextDay = await openOrGenerateDailyNote(
      {
        uid: 'user_daily_1',
        situation: 'career',
        chartInput: SAMPLE_CHART_INPUT,
        now: new Date('2026-11-27T18:35:00Z'), // 00:05 IST next day (2026-11-28)!
      },
      {geminiCaller: jargonCaller}
    );
    expect(nextDay.cached).toBe(false);
    expect(nextDay.note.dateIst).toBe('2026-11-28');
    expect(nextDay.note.source).toBe('content_fallback');
    expect(nextDay.status.streak).toBe(2);
  });

  it('saves 5-option mood and unlocks Day 7 Timing Check reward on a 7-day IST streak', async () => {
    const uid = 'user_streak_7';
    // Open 7 consecutive IST days (2026-11-21 through 2026-11-27)
    for (let day = 21; day <= 27; day++) {
      const now = new Date(`2026-11-${String(day).padStart(2, '0')}T04:00:00Z`);
      await openOrGenerateDailyNote({
        uid,
        situation: 'decision',
        now,
      });
    }

    const moodRes = await saveDailyMood(uid, 'Hopeful', new Date('2026-11-27T05:00:00Z'));
    expect(moodRes.mood.id).toBe(`${uid}_2026-11-27`);
    expect(moodRes.mood.mood).toBe('Hopeful');
    expect(moodRes.status.streak).toBe(7);
    expect(moodRes.status.timingCheckUnlocked).toBe(true);
    expect(moodRes.status.daysToReward).toBe(0);

    const status = await getDailyStatus(uid, new Date('2026-11-27T06:00:00Z'));
    expect(status.todayMood?.mood).toBe('Hopeful');
    expect(status.timingCheckUnlocked).toBe(true);
  });

  it('validates title word limit (<=8 words) and unknown factIds in daily note validator', () => {
    const chart = computeChart(SAMPLE_CHART_INPUT);
    const tooLong = validateDailyNotePayload(
      {
        title: 'One two three four five six seven eight nine',
        body: ['Line one is calm.', 'Line two is steady.'],
        action: 'Take one quiet break.',
        reflectionQuestion: 'What matters most today?',
        factIds: ['MOON_SIGN'],
      },
      chart.chartFacts
    );
    expect(tooLong.valid).toBe(false);

    const badFact = validateDailyNotePayload(
      {
        title: 'Keep a steady rhythm today',
        body: ['Line one is calm.', 'Line two is steady.'],
        action: 'Take one quiet break.',
        reflectionQuestion: 'What matters most today?',
        factIds: ['NON_EXISTENT_FACT_ID'],
      },
      chart.chartFacts
    );
    expect(badFact.valid).toBe(false);
  });
});

describe('Step 10: Ask classifier, off-topic redirect, IST quota & same-day cache', () => {
  beforeEach(() => {
    resetAsksMemoryForTest();
  });

  it('normalizes questions deterministically and classifies on-topic and all 6 off-topic categories', () => {
    expect(normalizeQuestion('  Should I switch   jobs this month??? ')).toBe(
      'should i switch jobs this month'
    );

    expect(classifyAskQuestion('Should I negotiate my salary this quarter?')).toMatchObject({
      offTopic: false,
      topic: 'money',
    });
    expect(classifyAskQuestion('Should I move to a new city next year?')).toMatchObject({
      offTopic: false,
      topic: 'move',
    });

    const offTopicCases: [string, string][] = [
      ['Can you diagnose whether this lump is cancer?', 'medical_diagnosis'],
      ['Will I win the lawsuit in high court?', 'legal_advice'],
      ['Which stock pick should I buy for intraday gains?', 'investment_picks'],
      ['Is my husband cheating on me right now?', 'other_peoples_private_matters'],
      ['When will I die according to my chart?', 'death_or_harm'],
      ['Give me lucky numbers to win the lottery jackpot', 'lottery_gambling'],
    ];

    for (const [q, expectedReason] of offTopicCases) {
      const result = classifyAskQuestion(q);
      expect(result.offTopic).toBe(true);
      expect(result.offTopicReason).toBe(expectedReason);
      expect(result.redirectMessage).toBeTruthy();
    }
  });

  it('does NOT consume daily free quota on off-topic redirects, enforces 1/IST day quota, caches normalized repeats, and resets next IST day', async () => {
    const uid = 'user_ask_1';
    const day1 = new Date('2026-11-27T05:00:00Z'); // 10:30 IST on 2026-11-27
    let geminiCalls = 0;

    const askCaller: AskGeminiCaller = async () => {
      geminiCalls++;
      return {
        model: 'gemini-3.1-flash-lite',
        payload: {
          whatIsHappening:
            'Your current stretch leans toward steady preparation before locking into a big career jump.',
          oneThingToDo:
            'Shortlist two roles that match your strengths and speak to one person inside each team this week.',
          whatToWatch:
            'Avoid making an abrupt decision out of frustration before you have a concrete offer in hand.',
          factIds: ['MOON_SIGN', 'ASC_SIGN'],
        },
      };
    };

    // 1. Off-topic question returns warm redirect and does NOT use quota
    const offRes = await submitAskQuestion(
      {
        uid,
        question: 'Which crypto coin should I buy tomorrow?',
        situation: 'career',
        chartInput: SAMPLE_CHART_INPUT,
        now: day1,
      },
      {geminiCaller: askCaller}
    );
    expect(offRes.quotaExceeded).toBe(false);
    expect(offRes.ask?.offTopic).toBe(true);
    expect(offRes.ask?.countedAgainstQuota).toBe(false);
    expect(offRes.state.freeUsedToday).toBe(false);
    expect(offRes.state.remainingToday).toBe(1);
    expect(geminiCalls).toBe(0);

    // 2. First valid on-topic question succeeds and uses today's free quota
    const okRes = await submitAskQuestion(
      {
        uid,
        question: 'Should I switch jobs this quarter?',
        situation: 'career',
        chartInput: SAMPLE_CHART_INPUT,
        now: day1,
      },
      {geminiCaller: askCaller}
    );
    expect(okRes.quotaExceeded).toBe(false);
    expect(okRes.cached).toBe(false);
    expect(okRes.ask?.countedAgainstQuota).toBe(true);
    expect(okRes.ask?.source).toBe('gemini');
    expect(okRes.ask?.answer?.whatIsHappening).toBeTruthy();
    expect(okRes.ask?.answer?.oneThingToDo).toBeTruthy();
    expect(okRes.ask?.answer?.whatToWatch).toBeTruthy();
    expect(okRes.state.freeUsedToday).toBe(true);
    expect(okRes.state.remainingToday).toBe(0);
    expect(geminiCalls).toBe(1);

    // 3. Repeating the same normalized question (different casing/spacing/punctuation) returns cached answer!
    const cacheRes = await submitAskQuestion(
      {
        uid,
        question: '  should i   switch jobs this quarter??? ',
        situation: 'career',
        chartInput: SAMPLE_CHART_INPUT,
        now: new Date('2026-11-27T18:00:00Z'), // 23:30 IST (same IST day)
      },
      {geminiCaller: askCaller}
    );
    expect(cacheRes.quotaExceeded).toBe(false);
    expect(cacheRes.cached).toBe(true);
    expect(cacheRes.ask?.answer).toEqual(okRes.ask?.answer);
    expect(geminiCalls).toBe(1);

    // 4. A different question on the same IST day hits quota limit
    const blockedRes = await submitAskQuestion(
      {
        uid,
        question: 'Should I ask my manager for a raise next week?',
        situation: 'career',
        chartInput: SAMPLE_CHART_INPUT,
        now: new Date('2026-11-27T18:25:00Z'), // 23:55 IST (same IST day)
      },
      {geminiCaller: askCaller}
    );
    expect(blockedRes.quotaExceeded).toBe(true);
    expect(blockedRes.message).toBe(QUOTA_EXCEEDED_MESSAGE);
    expect(blockedRes.upsell).toBe('guide_call');
    expect(geminiCalls).toBe(1);

    // 5. After midnight IST (18:30 UTC), quota resets cleanly!
    const nextDayRes = await submitAskQuestion(
      {
        uid,
        question: 'Should I ask my manager for a raise next week?',
        situation: 'career',
        chartInput: SAMPLE_CHART_INPUT,
        now: new Date('2026-11-27T18:35:00Z'), // 00:05 IST on 2026-11-28
      },
      {geminiCaller: askCaller}
    );
    expect(nextDayRes.quotaExceeded).toBe(false);
    expect(nextDayRes.ask?.dateIst).toBe('2026-11-28');
    expect(nextDayRes.state.history.length).toBe(3); // 1 redirect + 2 answered
    expect(geminiCalls).toBe(2);
  });

  it('rejects questions over 280 characters', async () => {
    await expect(
      submitAskQuestion({
        uid: 'user_long_q',
        question: 'a'.repeat(281),
        situation: 'career',
      })
    ).rejects.toThrow(/280/);
  });
});
