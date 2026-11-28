import {beforeEach, describe, expect, it} from 'vitest';
import {computeChart} from '../api/chart/engine.ts';
import {
  createTestUnlockOrderAndEntitlement,
  resetOrdersMemoryForTest,
} from '../api/orders/service.ts';
import {
  generateValidatedAstroNotes,
  validateAstroNotes,
} from '../api/packs/astroNotes.ts';
import {enforcePackSafety, scanPackSafety} from '../api/packs/safety.ts';
import {
  EntitlementRequiredError,
  addDaysIsoDate,
  approvePack,
  editPackInReview,
  generateClarityPack,
  resetPacksMemoryForTest,
  sendBackPack,
  togglePackStepCompletion,
} from '../api/packs/service.ts';
import type {PackPlanContent} from '../src/types/pack.ts';

const SAMPLE_CHART_INPUT = {
  birthDate: '1994-03-14',
  birthTime: '06:20',
  timeConfidence: 'exact' as const,
  lat: 12.9716,
  lng: 77.5946,
  asOfDate: '2026-11-27',
};

const CLEAN_PLAN: PackPlanContent = {
  headline: 'Steady groundwork before your next career step.',
  whatIsHappening: [
    'You are employed with an offer in hand, so you are deciding from a position of strength.',
    'This stretch rewards clear questions and quiet verification before committing.',
    'Your pace works best when each choice rests on real-world proof.',
  ],
  options: [
    {
      title: 'Negotiate clarity on the new role',
      summary: 'Ask for a brief walkthrough of the first 90 days before signing.',
      upside: 'Replaces assumptions with concrete expectations.',
      tradeOff: 'Delays your final answer by a few days.',
    },
    {
      title: 'Test internal growth first',
      summary: 'Share your goals calmly with your current manager this week.',
      upside: 'Preserves stability while surfacing hidden upside.',
      tradeOff: 'Requires one candid conversation.',
    },
    {
      title: 'Set a firm decision date',
      summary: 'Collect facts for five days, then choose cleanly on day six.',
      upside: 'Prevents lingering indecision and mental fatigue.',
      tradeOff: 'Leaves no room for endless second-guessing.',
    },
  ],
  sevenDayPlan: [
    {id: 'step_1', dayLabel: 'Day 1', text: 'Write down your three non-negotiables.', done: false},
    {id: 'step_2', dayLabel: 'Day 2', text: 'Speak with one person who works in that team.', done: false},
    {id: 'step_3', dayLabel: 'Days 3–4', text: 'Compare total compensation and daily rhythm.', done: false},
    {id: 'step_4', dayLabel: 'Day 5', text: 'Take one quiet evening away from screens.', done: false},
    {id: 'step_5', dayLabel: 'Days 6–7', text: 'Make your call and message both sides kindly.', done: false},
  ],
  whatToAvoid: [
    'Signing under artificial urgency late at night.',
    'Polling too many people who do not know your priorities.',
    'Treating patience as hesitation.',
  ],
  checkInQuestion: 'Which conversation this week gave you the clearest signal about your next move?',
};

describe('Astro notes validator & single retry (Step 7C 2-3)', () => {
  const chart = computeChart(SAMPLE_CHART_INPUT);

  it('drops notes with unknown factIds, missing factIds, banned jargon, or ungrounded signs', () => {
    const result = validateAstroNotes(
      {
        notes: [
          {
            theme: 'Grounded',
            text: `With ${chart.ascendant.sign} rising, steady planning fits you well.`,
            factIds: ['ASC_SIGN'],
          },
          {
            theme: 'Bad ID',
            text: 'Saturn asks for patience here.',
            factIds: ['DOES_NOT_EXIST_FACT'],
          },
          {
            theme: 'Empty IDs',
            text: 'A calm stretch ahead.',
            factIds: [],
          },
          {
            theme: 'Jargon leak',
            text: 'In Vedic Vimshottari Dasha this looks strong.',
            factIds: ['DASHA_CURRENT_MD'],
          },
        ],
      },
      chart.chartFacts
    );

    expect(result.validNotes).toHaveLength(1);
    expect(result.validNotes[0].factIds).toEqual(['ASC_SIGN']);
    expect(result.droppedCount).toBe(3);
  });

  it('retries once when first attempt has dropped notes and accepts the clean retry', async () => {
    let calls = 0;
    const mockCaller = async () => {
      calls++;
      if (calls === 1) {
        return {
          model: 'gemini-3.1-flash-lite',
          payload: {
            notes: [
              {
                theme: 'Bad',
                text: 'Guaranteed success in Lahiri Jyotish.',
                factIds: ['FAKE_ID'],
              },
            ],
          },
        };
      }
      return {
        model: 'gemini-3.1-flash-lite',
        payload: {
          notes: [
            {
              theme: 'Pace',
              text: `Your ${chart.ascendant.sign} rising favours deliberate steps.`,
              factIds: ['ASC_SIGN'],
            },
            {
              theme: 'Rhythm',
              text: `Life number ${chart.lifePath.number} supports steady weekly progress.`,
              factIds: ['LIFE_PATH_NUMBER'],
            },
          ],
        },
      };
    };

    const res = await generateValidatedAstroNotes(
      {
        situation: 'career',
        situationLabel: 'Career',
        contextPairs: [{question: 'Where are you now?', answer: 'Employed', chip: 'Employed'}],
        note: '',
        chartFacts: chart.chartFacts,
      },
      mockCaller
    );

    expect(calls).toBe(2);
    expect(res.retried).toBe(true);
    expect(res.droppedCount).toBe(1);
    expect(res.notes).toHaveLength(2);
    expect(res.notes.every((n) => n.factIds.every((id) => id in chart.chartFacts))).toBe(true);
  });
});

describe('Safety module (Step 7C 7)', () => {
  it('flags medical, legal, financial certainty, death, fear, guarantees, and raw jargon', () => {
    const unsafePlan: PackPlanContent = {
      ...CLEAN_PLAN,
      headline: 'You are guaranteed to win the lawsuit and double your money.',
      whatIsHappening: [
        'You should stop taking your medication right away.',
        'Beware of a serious accident and bad omen in this Sade Sati period.',
        'This Vedic Nakshatra reading is 100% certain.',
      ],
    };

    const flags = scanPackSafety(unsafePlan);
    const categories = new Set(flags.map((f) => f.category));
    expect(categories.has('medical')).toBe(true);
    expect(categories.has('legal')).toBe(true);
    expect(categories.has('financial')).toBe(true);
    expect(categories.has('death_or_harm')).toBe(true);
    expect(categories.has('fear')).toBe(true);
    expect(categories.has('guarantee')).toBe(true);
    expect(categories.has('jargon')).toBe(true);
  });

  it('rewrites once and clears safety flags when rewrite succeeds', async () => {
    const unsafePlan: PackPlanContent = {
      ...CLEAN_PLAN,
      headline: 'Your career move is 100% certain and guaranteed.',
    };

    let rewriteCalls = 0;
    const res = await enforcePackSafety(unsafePlan, [], async () => {
      rewriteCalls++;
      return CLEAN_PLAN;
    });

    expect(rewriteCalls).toBe(1);
    expect(res.safetyRewritten).toBe(true);
    expect(res.safetyFlags).toHaveLength(0);
    expect(res.plan.headline).toBe(CLEAN_PLAN.headline);
  });

  it('preserves remaining safetyFlags for guide review if single rewrite still has a violation', async () => {
    const unsafePlan: PackPlanContent = {
      ...CLEAN_PLAN,
      headline: 'This is guaranteed to cure your stress.',
    };

    const res = await enforcePackSafety(unsafePlan, [], async (plan) => ({
      ...plan,
      headline: 'This Vedic reading is calm.',
    }));

    expect(res.safetyRewritten).toBe(true);
    expect(res.safetyFlags.some((f) => f.category === 'jargon')).toBe(true);
  });
});

describe('End-to-end Clarity Pack pipeline & Guide review lifecycle (Steps 7C + 7D + 8)', () => {
  beforeEach(() => {
    resetOrdersMemoryForTest();
    resetPacksMemoryForTest();
  });

  it('blocks pack generation when user has no entitlement', async () => {
    await expect(
      generateClarityPack({
        uid: 'uid_no_entitlement',
        chartInput: SAMPLE_CHART_INPUT,
        situation: 'career',
        contextAnswers: [0, 2, 0],
      })
    ).rejects.toBeInstanceOf(EntitlementRequiredError);
  });

  it('runs pipeline -> deterministic seeded card -> status in_review -> guide approve -> released (+7d check-in) -> owner step toggle', async () => {
    const uid = 'uid_entitled_1';
    await createTestUnlockOrderAndEntitlement(uid, 'clarity_pack');

    const chart = computeChart(SAMPLE_CHART_INPUT);

    const mockHooks = {
      packIdOverride: 'pack_deterministic_001',
      astroNotesCaller: async () => ({
        model: 'gemini-3.1-flash-lite',
        payload: {
          notes: [
            {
              theme: 'Pace',
              text: `${chart.ascendant.sign} rising favours steady, proof-based steps.`,
              factIds: ['ASC_SIGN'],
            },
            {
              theme: 'Emotional clarity',
              text: `Moon in ${chart.planets.Moon.sign} responds well to quiet reflection.`,
              factIds: ['PL_MOON_SIGN'],
            },
          ],
        },
      }),
      planWriter: async () => ({
        plan: CLEAN_PLAN,
        writerProvider: 'claude-sonnet-4-5' as const,
        warning: null,
      }),
    };

    const first = await generateClarityPack(
      {
        uid,
        chartInput: SAMPLE_CHART_INPUT,
        situation: 'career',
        contextAnswers: [0, 2, 0],
        note: 'Comparing two roles',
      },
      mockHooks
    );

    // Run again with same uid + packId to verify deterministic seeded tarot card
    const second = await generateClarityPack(
      {
        uid,
        chartInput: SAMPLE_CHART_INPUT,
        situation: 'career',
        contextAnswers: [0, 2, 0],
      },
      mockHooks
    );

    expect(first.pack.status).toBe('in_review');
    expect(first.pack.tarotCard.seed).toBe(`${uid}:pack_deterministic_001`);
    expect(first.pack.tarotCard.id).toBe(second.pack.tarotCard.id);
    expect(first.pack.safetyFlags).toHaveLength(0);
    expect(first.pack.stepCompletions).toEqual([false, false, false, false, false]);

    // Owner cannot tick steps before guide releases the pack
    await expect(togglePackStepCompletion(uid, first.pack.id, 0, true)).rejects.toThrow(
      /released/i
    );

    // Guide edits headline before approving
    const edited = await editPackInReview(first.pack.id, {
      plan: {headline: 'Calm, practical steps for your career choice.'},
      guideNotes: 'Checked tone and context.',
    });
    expect(edited.pack.plan.headline).toBe('Calm, practical steps for your career choice.');
    expect(edited.pack.guideNotes).toBe('Checked tone and context.');

    // Guide approves -> status becomes released with checkInDate = releasedAt + 7 days
    const approved = await approvePack(first.pack.id, 'guide_tvisha_1');
    expect(approved.pack.status).toBe('released');
    expect(approved.pack.releasedBy).toBe('guide_tvisha_1');
    expect(approved.pack.releasedAt).toBeTruthy();
    expect(approved.pack.checkInDate).toBe(addDaysIsoDate(approved.pack.releasedAt!, 7));

    // Owner can now tick step 0 and step 2
    const toggled = await togglePackStepCompletion(uid, first.pack.id, 0, true);
    expect(toggled.pack.stepCompletions).toEqual([true, false, false, false, false]);
    expect(toggled.pack.plan.sevenDayPlan[0].done).toBe(true);

    // Different user cannot toggle someone else's pack
    await expect(
      togglePackStepCompletion('other_uid', first.pack.id, 1, true)
    ).rejects.toThrow(/Forbidden/i);

    // Guide can send a pack back with status changes_requested
    const sentBack = await sendBackPack(first.pack.id, 'guide_tvisha_1', 'Soften option 3.');
    expect(sentBack.pack.status).toBe('changes_requested');
    expect(sentBack.pack.reviewFeedback).toBe('Soften option 3.');
  });
});
