import {beforeEach, describe, expect, it} from 'vitest';
import {listUserAsks, resetAsksMemoryForTest, submitAskQuestion} from '../api/ask/service.ts';
import {
  createCallRequest,
  getAllCallRequestsRaw,
  resetCallsMemoryForTest,
} from '../api/calls/service.ts';
import {getAnyCachedUserChart, saveUserChartCache} from '../api/chart/cache.ts';
import {computeChart} from '../api/chart/engine.ts';
import {
  createRefundRequest,
  deleteAllUserAccountData,
  getClientDetail,
  getConsoleCounts,
  getDashboardMetrics,
  getGuideNote,
  listUserRefundRequests,
  resetConsoleMemoryForTest,
  saveGuideNote,
  searchClients,
} from '../api/console/service.ts';
import {
  listAllDailyNotes,
  listAllMoods,
  openOrGenerateDailyNote,
  resetDailyMemoryForTest,
  saveDailyMood,
} from '../api/daily/service.ts';
import {
  createTestUnlockOrderAndEntitlement,
  getUserEntitlement,
  listUserOrders,
  resetOrdersMemoryForTest,
} from '../api/orders/service.ts';
import {
  approvePack,
  generateClarityPack,
  listPacksForReview,
  resetPacksMemoryForTest,
} from '../api/packs/service.ts';
import {
  collectAllFcmTokens,
  resetFcmTokensMemoryForTest,
  saveUserFcmToken,
} from '../api/push/service.ts';
import {
  generateFreeSummary,
  getSavedUserSummary,
  listAllFeedback,
  resetSummaryMemoryForTest,
  saveFeedbackRecord,
} from '../api/summary/service.ts';
import {
  enqueueWaMessage,
  listWaQueue,
  resetWaQueueMemoryForTest,
} from '../api/whatsapp/service.ts';
import type {ChartInput} from '../src/types/chart.ts';

const SAMPLE_CHART_INPUT: ChartInput = {
  birthDate: '1993-08-14',
  birthTime: '09:30',
  timeConfidence: 'exact',
  lat: 12.9716,
  lng: 77.5946,
  asOfDate: '2026-06-15',
};

const FIXED_NOW = new Date('2026-06-15T06:00:00.000Z'); // 11:30 AM IST

async function seedFullUserData(uid: string, name: string, phone: string) {
  const chart = computeChart(SAMPLE_CHART_INPUT);
  await saveUserChartCache(uid, chart);

  await generateFreeSummary(
    {
      uid,
      chartInput: SAMPLE_CHART_INPUT,
      situation: 'career',
      contextAnswers: [0, 1, 0],
      note: 'Weighing a role change',
    },
    async () => ({
      model: 'mock',
      payload: {
        headline: 'A steady season to sharpen options before moving.',
        whyFacts: [{text: 'Your Moon sign supports calm reflection.', factIds: ['MOON_SIGN']}],
        chips: ['Virgo rising', 'Gemini Moon', 'Life number 8'],
      },
    })
  );

  await saveFeedbackRecord(uid, {
    situation: 'career',
    userStatus: 'Employed',
    fit: 'yes',
    comment: 'Feels accurate',
    fitLine: 'Grounded check line',
    summaryHeadline: 'A steady season to sharpen options before moving.',
  });

  await createTestUnlockOrderAndEntitlement(uid, 'clarity_pack_call');

  const {pack} = await generateClarityPack(
    {
      uid,
      userName: name,
      userPhone: phone,
      chartInput: SAMPLE_CHART_INPUT,
      situation: 'career',
      contextAnswers: [0, 1, 0],
      note: 'Considering next move',
    },
    {
      astroNotesCaller: async () => ({
        payload: {
          notes: [
            {
              theme: 'Pacing',
              text: 'Current phase supports steady preparation.',
              factIds: ['MOON_SIGN'],
            },
          ],
        },
        model: 'mock',
      }),
      planWriter: async (input) => ({
        plan: {
          headline: 'Steady preparation opens calmer choices this month.',
          whatIsHappening: [
            'You are carrying real workload pressure while looking ahead.',
            'Clarity improves once you separate fatigue from fit.',
            'Small conversations bring better signals than rushing.',
          ],
          options: [
            {
              title: 'Prepare quietly',
              summary: 'Update your work samples while staying steady.',
              upside: 'Keeps income and leverage intact.',
              tradeOff: 'Takes a few extra quiet weeks.',
            },
            {
              title: 'Explore internally',
              summary: 'Ask about scope shifts within your current company.',
              upside: 'Faster feedback with lower transition friction.',
              tradeOff: 'Depends on team budget.',
            },
            {
              title: 'Pause and recharge',
              summary: 'Protect two weeks of rest before deciding.',
              upside: 'Restores perspective before interviews.',
              tradeOff: 'Delays immediate applications.',
            },
          ],
          sevenDayPlan: [
            {id: 's1', dayLabel: 'Day 1', text: 'Write down your top three priorities.', done: false},
            {id: 's2', dayLabel: 'Day 2', text: 'Update two recent project highlights.', done: false},
            {id: 's3', dayLabel: 'Day 4', text: 'Message one trusted peer for a coffee chat.', done: false},
            {id: 's4', dayLabel: 'Day 6', text: 'Shortlist three roles that match your pace.', done: false},
            {id: 's5', dayLabel: 'Day 7', text: 'Review what felt energizing this week.', done: false},
          ],
          whatToAvoid: ['Avoid resigning in frustration without a calm backup plan.'],
          checkInQuestion: `Which small step felt lightest for ${input.situationLabel.toLowerCase()}?`,
        },
        writerProvider: 'claude-sonnet-4-5',
        warning: null,
      }),
    }
  );

  await createCallRequest({
    uid,
    packId: pack.id,
    userName: name,
    userPhone: phone,
    windows: [
      {date: '2026-06-18', slot: 'Morning'},
      {date: '2026-06-19', slot: 'Evening'},
    ],
    language: 'English',
    question: 'Should I pace my role switch over the next quarter?',
  });

  await openOrGenerateDailyNote(
    {
      uid,
      situation: 'career',
      contextAnswers: [0, 1, 0],
      chartInput: SAMPLE_CHART_INPUT,
      now: FIXED_NOW,
    },
    {
      geminiCaller: async () => ({
        model: 'mock',
        payload: {
          title: 'Take one calm step today',
          body: [
            'Today favors finishing one meaningful thread rather than juggling five.',
            'Give yourself ten quiet minutes before replying to urgent requests.',
          ],
          action: 'Block 30 focused minutes on your main priority.',
          reflectionQuestion: 'Which task would make the rest of your week lighter?',
          factIds: ['MOON_SIGN'],
        },
      }),
    }
  );

  await saveDailyMood(uid, 'Calm', FIXED_NOW);

  await submitAskQuestion(
    {
      uid,
      question: 'Should I prepare to switch roles this quarter?',
      situation: 'career',
      chartInput: SAMPLE_CHART_INPUT,
      now: FIXED_NOW,
    },
    {
      geminiCaller: async () => ({
        model: 'mock',
        payload: {
          whatIsHappening: 'This season supports steady preparation before making a leap.',
          oneThingToDo: 'Reach out to two peers for honest perspective this week.',
          whatToWatch: 'Avoid forcing a final decision on a low-energy evening.',
          factIds: ['MOON_SIGN'],
        },
      }),
    }
  );

  await saveUserFcmToken(uid, `fcm_token_valid_length_${uid}_0123456789abcdef`, 'VitestAgent');
  await saveGuideNote(uid, 'Prefers morning calls in English.', 'guide@divtara.app');
  await createRefundRequest({
    uid,
    reason: 'Test refund marker',
    recordedBy: 'guide@divtara.app',
  });
  await enqueueWaMessage({
    dedupeKey: `manual_test:${uid}`,
    trigger: 'plan_released',
    uid,
    refId: pack.id,
    recipientName: name,
    recipientPhone: phone,
  });

  return {pack};
}

describe('DPDP Delete My Data & Ops Console Services (Steps 12 + 15)', () => {
  beforeEach(() => {
    resetOrdersMemoryForTest();
    resetPacksMemoryForTest();
    resetCallsMemoryForTest();
    resetWaQueueMemoryForTest();
    resetFcmTokensMemoryForTest();
    resetDailyMemoryForTest();
    resetAsksMemoryForTest();
    resetSummaryMemoryForTest();
    resetConsoleMemoryForTest();
  });

  it('deletes ALL collections for the requesting user while keeping other users untouched', async () => {
    await seedFullUserData('user_delete_me', 'Asha Rao', '+919999990001');
    await seedFullUserData('user_keep_me', 'Rohan Mehta', '+919999990002');

    // Confirm user_delete_me has data across every single collection before deletion
    expect(await getAnyCachedUserChart('user_delete_me')).not.toBeNull();
    expect(await getSavedUserSummary('user_delete_me')).not.toBeNull();
    expect((await listAllFeedback()).filter((f) => f.uid === 'user_delete_me')).toHaveLength(1);
    expect(await getUserEntitlement('user_delete_me')).not.toBeNull();
    expect(await listUserOrders('user_delete_me')).toHaveLength(1);
    expect((await listPacksForReview('all')).filter((p) => p.uid === 'user_delete_me')).toHaveLength(1);
    expect((await getAllCallRequestsRaw()).filter((c) => c.uid === 'user_delete_me')).toHaveLength(1);
    expect((await listAllDailyNotes()).filter((d) => d.uid === 'user_delete_me')).toHaveLength(1);
    expect((await listAllMoods()).filter((m) => m.uid === 'user_delete_me')).toHaveLength(1);
    expect(await listUserAsks('user_delete_me')).toHaveLength(1);
    expect((await collectAllFcmTokens()).filter((t) => t.uid === 'user_delete_me')).toHaveLength(1);
    expect(await getGuideNote('user_delete_me')).not.toBeNull();
    expect((await listWaQueue('all')).filter((w) => w.uid === 'user_delete_me')).toHaveLength(1);
    expect(await listUserRefundRequests('user_delete_me')).toHaveLength(1);

    // Execute full DPDP deletion for user_delete_me
    const res = await deleteAllUserAccountData('user_delete_me');
    expect(res.ok).toBe(true);
    expect(res.deletedCollections).toEqual(
      expect.arrayContaining([
        'users',
        'consentLogs',
        'fcmTokens',
        'charts',
        'summaries',
        'feedback',
        'orders',
        'entitlements',
        'packs',
        'callRequests',
        'dailyNotes',
        'moods',
        'asks',
        'guideNotes',
        'waQueue',
        'refundRequests',
      ])
    );

    // Assert zero records remain for user_delete_me across ALL collections
    expect(await getAnyCachedUserChart('user_delete_me')).toBeNull();
    expect(await getSavedUserSummary('user_delete_me')).toBeNull();
    expect((await listAllFeedback()).filter((f) => f.uid === 'user_delete_me')).toHaveLength(0);
    expect(await getUserEntitlement('user_delete_me')).toBeNull();
    expect(await listUserOrders('user_delete_me')).toHaveLength(0);
    expect((await listPacksForReview('all')).filter((p) => p.uid === 'user_delete_me')).toHaveLength(0);
    expect((await getAllCallRequestsRaw()).filter((c) => c.uid === 'user_delete_me')).toHaveLength(0);
    expect((await listAllDailyNotes()).filter((d) => d.uid === 'user_delete_me')).toHaveLength(0);
    expect((await listAllMoods()).filter((m) => m.uid === 'user_delete_me')).toHaveLength(0);
    expect(await listUserAsks('user_delete_me')).toHaveLength(0);
    expect((await collectAllFcmTokens()).filter((t) => t.uid === 'user_delete_me')).toHaveLength(0);
    expect(await getGuideNote('user_delete_me')).toBeNull();
    expect((await listWaQueue('all')).filter((w) => w.uid === 'user_delete_me')).toHaveLength(0);
    expect(await listUserRefundRequests('user_delete_me')).toHaveLength(0);

    // Assert user_keep_me is completely untouched
    expect(await getSavedUserSummary('user_keep_me')).not.toBeNull();
    expect(await listUserOrders('user_keep_me')).toHaveLength(1);
    expect((await listPacksForReview('all')).filter((p) => p.uid === 'user_keep_me')).toHaveLength(1);
    expect(await getGuideNote('user_keep_me')).not.toBeNull();
    expect(await listUserRefundRequests('user_keep_me')).toHaveLength(1);
  });

  it('computes console counts, client search/detail, and IST dashboard metrics accurately', async () => {
    const {pack} = await seedFullUserData('user_console_1', 'Meera Iyer', '+919876543210');

    const countsBefore = await getConsoleCounts();
    expect(countsBefore.inReviewPacks).toBe(1);
    expect(countsBefore.callsNeedingScheduling).toBe(1);
    expect(countsBefore.pendingWhatsapp).toBe(1);

    // Search by name and by phone
    const byName = await searchClients('meera');
    expect(byName).toHaveLength(1);
    expect(byName[0].uid).toBe('user_console_1');

    const byPhone = await searchClients('9876543210');
    expect(byPhone).toHaveLength(1);

    // Client detail view
    const detail = await getClientDetail('user_console_1', FIXED_NOW);
    expect(detail).not.toBeNull();
    expect(detail?.profile.name).toBe('Meera Iyer');
    expect(detail?.chartSummaryChips).toHaveLength(3);
    expect(detail?.packs).toHaveLength(1);
    expect(detail?.packs[0].completionPct).toBe(0);
    expect(detail?.moodsLast14Days).toHaveLength(1);
    expect(detail?.streak).toBe(1);
    expect(detail?.orders[0].mode).toBe('TEST');
    expect(detail?.guideNote?.note).toContain('morning calls');
    expect(detail?.refundRequests).toHaveLength(1);

    // Approve pack so dashboard tracks released pack + median review time
    await approvePack(pack.id, 'guide_1');

    const dashboard = await getDashboardMetrics(FIXED_NOW);
    expect(dashboard.todayIst).toBe('2026-06-15');
    expect(dashboard.dailySeries).toHaveLength(7);
    expect(dashboard.last7Days.dailyNotesOpened).toBe(1);
    expect(dashboard.last7Days.asksTotal).toBe(1);
    expect(dashboard.last7Days.asksRedirected).toBe(0);
    expect(dashboard.last7Days.testUnlocksByProduct.clarity_pack_call).toBe(1);
    expect(dashboard.last7Days.packsReleased).toBe(1);
    expect(dashboard.last7Days.fitYes).toBe(1);
  });
});
