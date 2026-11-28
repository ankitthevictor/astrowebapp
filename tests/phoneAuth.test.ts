import {describe, expect, it} from 'vitest';
import {extractAuthErrorInfo} from '../src/components/screens/PhoneLoginScreen';
import {normalizePhoneNumber} from '../src/lib/validation';

describe('PhoneLoginScreen error mapping & E.164 normalization', () => {
  it('normalizes the Firebase test phone number to strict E.164', () => {
    expect(normalizePhoneNumber('+91 9999999999')).toBe('+919999999999');
    expect(normalizePhoneNumber('9999999999')).toBe('+919999999999');
    expect(normalizePhoneNumber('+919999999999')).toBe('+919999999999');
  });

  it('maps only auth/operation-not-allowed to a not-enabled message', () => {
    const bare = extractAuthErrorInfo({
      code: 'auth/operation-not-allowed',
      message: 'Firebase: Error (auth/operation-not-allowed).',
    });
    expect(bare.code).toBe('auth/operation-not-allowed');
    expect(bare.friendly).toMatch(/not enabled/i);

    const regionBlocked = extractAuthErrorInfo({
      code: 'auth/operation-not-allowed',
      message:
        'Firebase: SMS unable to be sent until this region enabled by the app developer. (auth/operation-not-allowed).',
    });
    expect(regionBlocked.code).toBe('auth/operation-not-allowed');
    expect(regionBlocked.friendly).toMatch(/SMS region policy/i);

    for (const otherCode of [
      'auth/invalid-phone-number',
      'auth/too-many-requests',
      'auth/unauthorized-domain',
      'auth/captcha-check-failed',
      'auth/invalid-app-credential',
      'auth/internal-error',
    ]) {
      const info = extractAuthErrorInfo({code: otherCode, message: otherCode});
      expect(info.friendly).not.toMatch(/Phone sign-in is not enabled/i);
    }
  });
});
