import {beforeEach, describe, expect, it} from 'vitest';
import {createLiveRazorpayOrderStub} from '../api/orders/razorpayStub.ts';
import {
  CLARITY_PRODUCTS,
  createTestUnlockOrderAndEntitlement,
  evaluateTestUnlockEligibility,
  getUserEntitlement,
  isPreviewOrDevHost,
  resetOrdersMemoryForTest,
} from '../api/orders/service.ts';

describe('Test-payment mode gating (Step 7B)', () => {
  beforeEach(() => {
    resetOrdersMemoryForTest();
  });

  it('defines Clarity Pack (Rs 499) and Clarity Pack + Guide call (Rs 999)', () => {
    expect(CLARITY_PRODUCTS.clarity_pack.amount).toBe(499);
    expect(CLARITY_PRODUCTS.clarity_pack.includesGuideCall).toBe(false);
    expect(CLARITY_PRODUCTS.clarity_pack_call.amount).toBe(999);
    expect(CLARITY_PRODUCTS.clarity_pack_call.includesGuideCall).toBe(true);
  });

  it('recognizes preview and dev hosts only', () => {
    expect(isPreviewOrDevHost('localhost:3000')).toBe(true);
    expect(isPreviewOrDevHost('127.0.0.1:3000')).toBe(true);
    expect(
      isPreviewOrDevHost('ais-dev-cf2jrflmptdpoxz7477yp2-491029098429.asia-southeast1.run.app')
    ).toBe(true);
    expect(
      isPreviewOrDevHost('ais-pre-cf2jrflmptdpoxz7477yp2-491029098429.asia-southeast1.run.app')
    ).toBe(true);

    expect(isPreviewOrDevHost('app.divtara.com')).toBe(false);
    expect(isPreviewOrDevHost('divtara-prod-12345.asia-southeast1.run.app')).toBe(false);
    expect(isPreviewOrDevHost('')).toBe(false);
  });

  it('denies test unlock whenever PAYMENTS_MODE=live, even on localhost and allowlisted phone', () => {
    const res = evaluateTestUnlockEligibility({
      paymentsModeRaw: 'live',
      hostHeader: 'localhost:3000',
      phoneNumber: '+919999999999',
      testPhoneAllowlistRaw: '+919999999999',
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('PAYMENTS_MODE');
  });

  it('allows test unlock in test mode on preview/dev host for any verified user', () => {
    const res = evaluateTestUnlockEligibility({
      paymentsModeRaw: 'test',
      hostHeader: 'ais-dev-cf2jrflmptdpoxz7477yp2-491029098429.asia-southeast1.run.app',
      phoneNumber: '+918888888888',
    });
    expect(res).toEqual({allowed: true, reason: null, matchedBy: 'preview_host'});
  });

  it('allows test unlock on production host ONLY if phone is in TEST_PHONE_ALLOWLIST (defaults to +919999999999)', () => {
    const defaultAllowed = evaluateTestUnlockEligibility({
      paymentsModeRaw: undefined, // defaults to "test"
      hostHeader: 'app.divtara.com',
      phoneNumber: '+919999999999',
      testPhoneAllowlistRaw: undefined,
    });
    expect(defaultAllowed).toEqual({allowed: true, reason: null, matchedBy: 'phone_allowlist'});

    const customAllowed = evaluateTestUnlockEligibility({
      paymentsModeRaw: 'test',
      hostHeader: 'app.divtara.com',
      phoneNumber: '+919876543210',
      testPhoneAllowlistRaw: '+919999999999, +919876543210',
    });
    expect(customAllowed).toEqual({allowed: true, reason: null, matchedBy: 'phone_allowlist'});

    const denied = evaluateTestUnlockEligibility({
      paymentsModeRaw: 'test',
      hostHeader: 'app.divtara.com',
      phoneNumber: '+917777777777',
      testPhoneAllowlistRaw: '+919999999999',
    });
    expect(denied.allowed).toBe(false);
  });

  it('creates orders/{id} with mode TEST, status paid_test and grants entitlements/{uid}', async () => {
    const {order, entitlement} = await createTestUnlockOrderAndEntitlement(
      'uid_test_1',
      'clarity_pack_call'
    );

    expect(order.uid).toBe('uid_test_1');
    expect(order.product).toBe('clarity_pack_call');
    expect(order.amount).toBe(999);
    expect(order.mode).toBe('TEST');
    expect(order.status).toBe('paid_test');
    expect(order.createdAt).toBeTruthy();

    expect(entitlement.uid).toBe('uid_test_1');
    expect(entitlement.clarityPack).toBe(true);
    expect(entitlement.guideCallIncluded).toBe(true);
    expect(entitlement.activeOrderId).toBe(order.id);

    const fetched = await getUserEntitlement('uid_test_1');
    expect(fetched?.activeOrderId).toBe(order.id);
    expect(fetched?.clarityPack).toBe(true);
  });

  it('keeps live Razorpay explicitly stubbed and unimplemented', () => {
    expect(() =>
      createLiveRazorpayOrderStub({uid: 'uid_test_1', product: 'clarity_pack'})
    ).toThrow(/Razorpay/i);
  });
});
