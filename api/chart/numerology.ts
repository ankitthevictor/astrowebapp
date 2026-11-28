import type {LifePathInfo} from '../../src/types/chart.ts';

const MASTER_NUMBERS = new Set([11, 22, 33]);

function digitSum(n: number): number {
  let sum = 0;
  let value = Math.abs(Math.trunc(n));
  while (value > 0) {
    sum += value % 10;
    value = Math.floor(value / 10);
  }
  return sum;
}

/**
 * Compute numerology Life Path Number from YYYY-MM-DD birth date.
 * Sums all digits of the birth date and reduces iteratively while preserving
 * Master Numbers 11, 22, and 33.
 */
export function computeLifePathNumber(birthDate: string): LifePathInfo {
  const digits = birthDate.replace(/\D/g, '');
  if (digits.length !== 8) {
    throw new Error('birthDate must contain 8 digits (YYYY-MM-DD) for life path calculation.');
  }

  let current = 0;
  for (const ch of digits) {
    current += Number.parseInt(ch, 10);
  }

  const rawSum = current;
  const reductionSteps: number[] = [current];

  while (current > 9 && !MASTER_NUMBERS.has(current)) {
    current = digitSum(current);
    reductionSteps.push(current);
  }

  return {
    number: current,
    isMasterNumber: MASTER_NUMBERS.has(current),
    rawSum,
    reductionSteps,
  };
}
