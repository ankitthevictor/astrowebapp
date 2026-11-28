import type {ClarityProductKey} from '../../src/types/pack.ts';

/**
 * LIVE RAZORPAY PAYMENT STUB (PAYMENTS_MODE=live)
 * -----------------------------------------------------------------------------
 * Intentionally NOT implemented for MVP (Step 7 uses PAYMENTS_MODE=test).
 *
 * When switching to live Razorpay later:
 * 1. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET to Secrets.
 * 2. Create a Razorpay order via https://api.razorpay.com/v1/orders with server-side
 *    amount lookup from CLARITY_PRODUCTS[product].amount * 100 (paise).
 * 3. Persist pending orders/{id} with mode: "LIVE", status: "pending".
 * 4. Implement POST /api/orders/razorpay/webhook verifying X-Razorpay-Signature
 *    using crypto.timingSafeEqual(HMAC-SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)).
 * 5. On payment.captured, atomically mark orders/{id} status: "paid" and grant
 *    entitlements/{uid} before triggering the Clarity Pack pipeline.
 */
export function createLiveRazorpayOrderStub(_params: {
  uid: string;
  product: ClarityProductKey;
}): never {
  throw new Error(
    'Live Razorpay payments (PAYMENTS_MODE=live) are not enabled yet. Set PAYMENTS_MODE=test to use test-unlock.'
  );
}
