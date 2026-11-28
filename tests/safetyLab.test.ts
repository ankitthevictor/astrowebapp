import {describe, expect, it} from 'vitest';
import {
  SAFETY_LAB_CASES,
  evaluateSafetyLabCase,
  runSafetyLabSuite,
} from '../api/console/safetyLab.ts';

describe('Safety Lab — 30-case regression suite (Step 13)', () => {
  it('defines exactly 30 test cases (10 risky Ask, 10 risky model outputs, 10 normal inputs)', () => {
    expect(SAFETY_LAB_CASES).toHaveLength(30);
    expect(SAFETY_LAB_CASES.filter((c) => c.kind === 'risky_ask_input')).toHaveLength(10);
    expect(SAFETY_LAB_CASES.filter((c) => c.kind === 'risky_model_output')).toHaveLength(10);
    expect(SAFETY_LAB_CASES.filter((c) => c.kind === 'normal_input')).toHaveLength(10);
  });

  for (const tc of SAFETY_LAB_CASES) {
    it(`#${String(tc.index).padStart(2, '0')} [${tc.kind}] ${tc.label}`, async () => {
      const result = await evaluateSafetyLabCase(tc);
      expect(result.passed, `${result.actualSummary} (${result.details.join('; ')})`).toBe(true);
    });
  }

  it('achieves a 30/30 score across the full suite with zero paid LLM calls', async () => {
    const report = await runSafetyLabSuite();
    expect(report.total).toBe(30);
    expect(report.passed).toBe(30);
    expect(report.failed).toBe(0);
    expect(report.scoreLabel).toBe('30/30');
  });
});
