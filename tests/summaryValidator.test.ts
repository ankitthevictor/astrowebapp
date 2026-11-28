import {describe, expect, it} from 'vitest';
import {computeChart} from '../api/chart/engine.ts';
import {GEMINI_PATTERN_SYSTEM_PROMPT, buildPatternUserPrompt} from '../api/summary/prompt.ts';
import {
  GEMINI_SUMMARY_MODEL,
  GEMINI_SUMMARY_TEMPERATURE,
  generateFreeSummary,
  type GeminiPatternCaller,
} from '../api/summary/service.ts';
import {validatePatternOutput} from '../api/summary/validator.ts';

const TEST_USER_CHART_INPUT = {
  birthDate: '1994-03-14',
  birthTime: '06:20',
  timeConfidence: 'exact' as const,
  lat: 12.9716,
  lng: 77.5946,
  asOfDate: '2026-11-27',
};

describe('Step 6 Free Summary validator & pipeline', () => {
  const chart = computeChart(TEST_USER_CHART_INPUT);

  it('uses temperature 0.3 and system prompt forbidding astrology system names and fear', () => {
    expect(GEMINI_SUMMARY_TEMPERATURE).toBe(0.3);
    expect(GEMINI_SUMMARY_MODEL).toBe('gemini-3.1-flash-lite');
    expect(GEMINI_PATTERN_SYSTEM_PROMPT).toContain('maximum 14 words');
    expect(GEMINI_PATTERN_SYSTEM_PROMPT).toContain('NEVER name any astrology system');
    expect(GEMINI_PATTERN_SYSTEM_PROMPT).toContain('factIds');
  });

  it('accepts valid grounded Gemini JSON and keeps up to 2 whyFacts citing real chartFacts IDs', () => {
    const res = validatePatternOutput(
      {
        headline: 'You build steadily, and this offer invites a clear choice.',
        whyFacts: [
          {
            text: 'Saturn sits in your rising sign, so you earn trust through steady, lasting work.',
            factIds: ['ASC_SIGN', 'PL_SATURN_HOUSE'],
          },
          {
            text: 'Your Moon in Pisces brings deep intuition alongside a practical life rhythm.',
            factIds: ['PL_MOON_SIGN', 'LIFE_PATH_NUMBER'],
          },
        ],
        chips: ['Aquarius rising', 'Pisces Moon', 'Life number 4'],
      },
      chart.chartFacts
    );

    expect(res.headlineValid).toBe(true);
    expect(res.headlineFailureReason).toBeNull();
    expect(res.validWhyFacts).toHaveLength(2);
    expect(res.droppedWhyFactsCount).toBe(0);
  });

  it('drops any whyFacts item citing a missing factId or ungrounded sign/system name', () => {
    const res = validatePatternOutput(
      {
        headline: 'Steady groundwork supports your next career step.',
        whyFacts: [
          {
            text: 'Rahu in your tenth house pulls you toward new kinds of work.',
            factIds: ['PL_RAHU_HOUSE', 'NON_EXISTENT_FACT_ID'],
          },
          {
            text: 'Your Vedic chart shows strong career growth.',
            factIds: ['PL_SATURN_HOUSE'],
          },
          {
            text: 'Saturn sits in your first house, favouring patient responsibility over rushed leaps.',
            factIds: ['PL_SATURN_HOUSE'],
          },
        ],
        chips: ['Aquarius rising', 'Pisces Moon', 'Life number 4'],
      },
      chart.chartFacts
    );

    expect(res.headlineValid).toBe(true);
    expect(res.droppedWhyFactsCount).toBe(2);
    expect(res.validWhyFacts).toHaveLength(1);
    expect(res.validWhyFacts[0].factIds).toEqual(['PL_SATURN_HOUSE']);
  });

  it('rejects headlines > 14 words, mentioning astrology systems, or claiming signs absent from chartFacts', () => {
    const tooLong = validatePatternOutput(
      {
        headline:
          'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen words here.',
        whyFacts: [],
      },
      chart.chartFacts
    );
    expect(tooLong.headlineValid).toBe(false);
    expect(tooLong.headlineFailureReason).toMatch(/14 words/i);

    const namesSystem = validatePatternOutput(
      {
        headline: 'Your Vedic dasha opens a calm career chapter.',
        whyFacts: [],
      },
      chart.chartFacts
    );
    expect(namesSystem.headlineValid).toBe(false);
    expect(namesSystem.headlineFailureReason).toMatch(/forbidden/i);

    // Sagittarius is NOT in 14 Mar 1994 06:20 Bengaluru natal planets, ascendant, or 2026-11-27 transits
    const ungroundedSign = validatePatternOutput(
      {
        headline: 'Sagittarius fire pushes you to accept this offer today.',
        whyFacts: [],
      },
      chart.chartFacts
    );
    expect(ungroundedSign.headlineValid).toBe(false);
    expect(ungroundedSign.headlineFailureReason).toMatch(/sagittarius/i);
  });

  it('regenerates ONCE when the first headline fails validation, and succeeds if the retry is valid', async () => {
    let calls = 0;
    const mockCaller: GeminiPatternCaller = async (prompt) => {
      calls++;
      if (calls === 1) {
        return {
          model: 'test-model',
          payload: {
            headline: 'Your Vedic horoscope points to Leo ambition right now.',
            whyFacts: [
              {text: 'Fake fact claim.', factIds: ['MADE_UP_ID']},
            ],
            chips: ['Aquarius rising', 'Pisces Moon', 'Life number 4'],
          },
        };
      }
      expect(prompt).toContain('PREVIOUS ATTEMPT FAILED VALIDATION');
      return {
        model: 'test-model',
        payload: {
          headline: 'Steady work built this choice; weigh the offer calmly.',
          whyFacts: [
            {
              text: 'Saturn in your first house rewards steady preparation before committing.',
              factIds: ['PL_SATURN_HOUSE', 'ASC_SIGN'],
            },
            {
              text: 'Rahu in your tenth house pulls you toward fresh, broader roles.',
              factIds: ['PL_RAHU_HOUSE'],
            },
          ],
          chips: ['Aquarius rising', 'Pisces Moon', 'Life number 4'],
        },
      };
    };

    const result = await generateFreeSummary(
      {
        uid: 'test-user-retry-pass',
        chartInput: TEST_USER_CHART_INPUT,
        situation: 'career',
        contextAnswers: [0, 2, 0], // Employed, 8+ yrs, Offer in hand
        note: '',
        forceRegenerate: true,
      },
      mockCaller
    );

    expect(calls).toBe(2);
    expect(result.summary.regenerated).toBe(true);
    expect(result.summary.source).toBe('gemini');
    expect(result.summary.headline).toBe('Steady work built this choice; weigh the offer calmly.');
    expect(result.summary.whyFacts).toHaveLength(2);
    expect(result.summary.chips).toEqual(['Aquarius rising', 'Pisces Moon', 'Life number 4']);
    expect(result.summary.fitLine).toContain('offer in hand');
  });

  it('falls back to situations.headline_default when both initial call and single retry fail validation', async () => {
    let calls = 0;
    const alwaysBadCaller: GeminiPatternCaller = async () => {
      calls++;
      return {
        model: 'test-model',
        payload: {
          headline: 'Your Vedic Vimshottari chart guarantees a promotion.',
          whyFacts: [
            {
              text: 'Rahu in your tenth house brings pull toward new kinds of work.',
              factIds: ['PL_RAHU_HOUSE'],
            },
          ],
          chips: ['Aquarius rising', 'Pisces Moon', 'Life number 4'],
        },
      };
    };

    const result = await generateFreeSummary(
      {
        uid: 'test-user-fallback',
        chartInput: TEST_USER_CHART_INPUT,
        situation: 'career',
        contextAnswers: [0, 2, 0],
        note: '',
        forceRegenerate: true,
      },
      alwaysBadCaller
    );

    expect(calls).toBe(2); // initial + 1 retry
    expect(result.summary.regenerated).toBe(true);
    expect(result.summary.source).toBe('fallback_default');
    expect(result.summary.headline).toBe('You build quietly, then outgrow the room.');
    expect(result.summary.whyFacts).toHaveLength(1);
  });

  it('includes real chartFacts IDs and user context in buildPatternUserPrompt', () => {
    const prompt = buildPatternUserPrompt({
      situation: 'career',
      situationLabel: 'Career',
      contextPairs: [
        {question: 'Where are you now?', answer: 'Employed', chip: 'Employed'},
        {question: 'Experience', answer: '8+ yrs', chip: '8+ yrs'},
        {question: 'An offer in hand?', answer: 'Yes', chip: 'Offer in hand'},
      ],
      note: '',
      chips: ['Aquarius rising', 'Pisces Moon', 'Life number 4'],
      chartFacts: chart.chartFacts,
    });

    expect(prompt).toContain('PL_SATURN_HOUSE');
    expect(prompt).toContain('PL_RAHU_HOUSE');
    expect(prompt).toContain('PL_MOON_SIGN');
    expect(prompt).toContain('Offer in hand');
  });
});
