import {beforeEach, describe, expect, it} from 'vitest';
import {buildSeedContentBundle} from '../api/content/seedData.ts';
import {
  CONTENT_CACHE_TTL_MS,
  drawSeededTarotCards,
  evaluateRatingsForRange,
  getActiveSituations,
  getAskChipsForSituation,
  getContentBundle,
  getContextLabelsAndChips,
  getContextQuestionsForSituation,
  getFitLineForSituationStatus,
  getPlaybookForSituationStage,
  pickDailyNoteForDate,
  reloadContentCache,
  resetContentCacheForTest,
  setContentRowStatus,
  upsertContentRow,
} from '../api/content/store.ts';
import {validateContentRow} from '../api/content/validation.ts';
import {CONTENT_COLLECTIONS} from '../src/types/content.ts';
import type {SituationKey} from '../src/types/divtara.ts';

const ALL_SITUATIONS: SituationKey[] = [
  'career',
  'love',
  'money',
  'family',
  'decision',
  'stuck',
];

describe('Step 5 Content Store seed catalog & helpers', () => {
  beforeEach(() => {
    resetContentCacheForTest();
  });

  it('seeds all 8 collections with every row marked DRAFT and passes strict schema validation', () => {
    const bundle = buildSeedContentBundle();

    for (const col of CONTENT_COLLECTIONS) {
      const rows = bundle[col];
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.status).toBe('DRAFT');
        expect(() => validateContentRow(col, row)).not.toThrow();
      }
    }

    expect(bundle.situations).toHaveLength(6);
    expect(bundle.context_questions).toHaveLength(18);
    expect(bundle.tarot).toHaveLength(78);
    expect(bundle.ask_chips.length).toBeGreaterThanOrEqual(18);
    expect(bundle.fit_lines.length).toBeGreaterThanOrEqual(20);
  });

  it('includes a 3-step practical playbook for EVERY situation x primary status combination', () => {
    const bundle = buildSeedContentBundle();

    let totalCombinations = 0;
    for (const sit of ALL_SITUATIONS) {
      const q0 = getContextQuestionsForSituation(bundle, sit).find((q) => q.question_index === 0);
      expect(q0).toBeDefined();
      for (const opt of q0!.options) {
        totalCombinations++;
        const pb = getPlaybookForSituationStage(bundle, sit, opt.label);
        expect(pb.situation).toBe(sit);
        expect(pb.stage.toLowerCase()).toBe(opt.label.toLowerCase());
        expect(pb.step_1.length).toBeGreaterThan(5);
        expect(pb.step_2.length).toBeGreaterThan(5);
        expect(pb.step_3.length).toBeGreaterThan(5);
        expect(pb.due_1.length).toBeGreaterThan(2);
        expect(pb.due_2.length).toBeGreaterThan(2);
        expect(pb.due_3.length).toBeGreaterThan(2);
        expect(pb.coach_type.length).toBeGreaterThan(2);
        expect(pb.practice.length).toBeGreaterThan(5);
      }
    }
    expect(totalCombinations).toBe(24);
    expect(bundle.playbooks).toHaveLength(24);
  });

  it('seeds at least 15 daily notes per situation with low-energy actions and good hour labels', () => {
    const bundle = buildSeedContentBundle();

    for (const sit of ALL_SITUATIONS) {
      const notes = bundle.daily_notes.filter((d) => d.situation === sit);
      expect(notes.length).toBeGreaterThanOrEqual(15);
      for (const n of notes) {
        expect(n.line.length).toBeGreaterThan(3);
        expect(n.insight.length).toBeGreaterThan(10);
        expect(n.action.length).toBeGreaterThan(5);
        expect(n.low_energy_action.length).toBeGreaterThan(5);
        expect(n.good_hour_label.length).toBeGreaterThan(3);
      }
    }

    // Deterministic per date
    const a = pickDailyNoteForDate(bundle, 'career', '2026-11-27');
    const b = pickDailyNoteForDate(bundle, 'career', '2026-11-27');
    expect(a.id).toBe(b.id);
  });

  it('seeds all 78 unique tarot cards with calm one-line reflection questions and deterministic seeded draws', () => {
    const bundle = buildSeedContentBundle();
    const names = new Set(bundle.tarot.map((t) => t.card));
    expect(names.size).toBe(78);

    const draw1 = drawSeededTarotCards(bundle, 'user-1:career:2026-11-27', 3);
    const draw2 = drawSeededTarotCards(bundle, 'user-1:career:2026-11-27', 3);
    expect(draw1).toHaveLength(3);
    expect(draw1.map((c) => c.id)).toEqual(draw2.map((c) => c.id));
    expect(new Set(draw1.map((c) => c.id)).size).toBe(3);
  });

  it('seeds ratings rules covering career, love, money, and energy across ranges and transit conditions', () => {
    const bundle = buildSeedContentBundle();
    const todayDefault = evaluateRatingsForRange(bundle, 'today', []);
    expect(todayDefault.map((m) => m.area)).toEqual(['Career', 'Love', 'Money', 'Energy']);
    for (const m of todayDefault) {
      expect(m.score).toBeGreaterThanOrEqual(1);
      expect(m.score).toBeLessThanOrEqual(5);
      expect(m.text.length).toBeGreaterThan(3);
    }

    const withChandrashtama = evaluateRatingsForRange(bundle, 'today', ['chandrashtama']);
    const energy = withChandrashtama.find((m) => m.area === 'Energy');
    expect(energy?.score).toBeLessThanOrEqual(2);
  });

  it('resolves Career + Employed + Offer in hand fit_line accurately', () => {
    const bundle = buildSeedContentBundle();
    const ctxMeta = getContextLabelsAndChips(bundle, 'career', [0, 2, 0]);
    expect(ctxMeta.userStatus).toBe('Employed');
    expect(ctxMeta.chips).toContain('Offer in hand');

    const fitLine = getFitLineForSituationStatus(
      bundle,
      'career',
      ctxMeta.userStatus,
      ctxMeta.chips
    );
    expect(fitLine).toContain('employed');
    expect(fitLine).toContain('offer in hand');
    expect(fitLine).toContain('choice point');
  });

  it('rejects invalid content rows via validateContentRow', () => {
    expect(() =>
      validateContentRow('ratings_rules', {
        id: 'rr_bad',
        status: 'DRAFT',
        area: 'career',
        transit_condition: 'default_today',
        rating: 9,
        line: 'Invalid rating out of range',
      })
    ).toThrow(/rating/i);

    expect(() =>
      validateContentRow('tarot', {
        id: 'bad id with spaces!',
        status: 'DRAFT',
        card: 'The Fool',
        reflection: 'Question?',
      })
    ).toThrow(/id/i);
  });

  it('caches content for 10 minutes and supports admin add, deactivate, and reload', async () => {
    expect(CONTENT_CACHE_TTL_MS).toBe(10 * 60 * 1000);
    const initial = await getContentBundle(false);
    expect(getActiveSituations(initial.bundle)).toHaveLength(6);

    const added = await upsertContentRow('ask_chips', {
      id: 'ask_career_test_custom',
      status: 'ACTIVE',
      situation: 'career',
      question: 'How do I negotiate the offer calmly?',
      sort_order: 99,
    });
    expect(added.row.id).toBe('ask_career_test_custom');

    const afterAdd = await getContentBundle(false);
    expect(getAskChipsForSituation(afterAdd.bundle, 'career')).toContain(
      'How do I negotiate the offer calmly?'
    );

    await setContentRowStatus('ask_chips', 'ask_career_test_custom', 'INACTIVE');
    const afterDeactivate = await getContentBundle(false);
    expect(getAskChipsForSituation(afterDeactivate.bundle, 'career')).not.toContain(
      'How do I negotiate the offer calmly?'
    );

    const reloaded = await reloadContentCache();
    expect(reloaded.loadedAt).toBeGreaterThanOrEqual(initial.loadedAt);
  });
});
