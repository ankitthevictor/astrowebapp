import {Router, type Request} from 'express';
import {getAuth} from 'firebase-admin/auth';
import {
  getAdminApp,
  getAdminDb,
  isDevEnvironment,
  markDevAdminUid,
  verifyBearerToken,
} from '../firebaseAdmin.ts';
import {createLiveRazorpayOrderStub} from './razorpayStub.ts';
import {
  CLARITY_PRODUCTS,
  createTestUnlockOrderAndEntitlement,
  evaluateTestUnlockEligibility,
  getPaymentsMode,
  getUserEntitlement,
  isPreviewOrDevHost,
  isValidClarityProduct,
} from './service.ts';

function getEffectiveHostHeader(req: Request): string {
  const forwarded = req.headers['x-forwarded-host'];
  if (typeof forwarded === 'string' && forwarded.trim()) return forwarded;
  if (Array.isArray(forwarded) && forwarded[0]) return forwarded[0];
  return typeof req.headers.host === 'string' ? req.headers.host : '';
}

export function createOrdersRouter(): Router {
  const router = Router();

  /**
   * GET /api/payments/config
   * Returns current PAYMENTS_MODE ("test" | "live"), product catalog, and host test-unlock flag.
   */
  router.get('/payments/config', (req, res) => {
    const mode = getPaymentsMode();
    const hostHeader = getEffectiveHostHeader(req);
    const previewHost = isPreviewOrDevHost(hostHeader);

    res.json({
      mode,
      testUnlockAvailableOnHost: mode === 'test' && previewHost,
      products: CLARITY_PRODUCTS,
    });
  });

  /**
   * GET /api/entitlements/me
   * Returns the authenticated user's current Clarity Pack entitlement.
   */
  router.get('/entitlements/me', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const entitlement = await getUserEntitlement(decoded.uid);
    res.json({entitlement});
  });

  /**
   * POST /api/orders/test-unlock
   * Grants a TEST order (orders/{id}) and entitlements/{uid} without charging.
   * Allowed ONLY when:
   *   PAYMENTS_MODE=test
   *   AND (host is a preview/dev host OR phone is in TEST_PHONE_ALLOWLIST).
   */
  router.post('/orders/test-unlock', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const eligibility = evaluateTestUnlockEligibility({
      paymentsModeRaw: process.env.PAYMENTS_MODE,
      hostHeader: getEffectiveHostHeader(req),
      phoneNumber: typeof decoded.phone_number === 'string' ? decoded.phone_number : null,
      testPhoneAllowlistRaw: process.env.TEST_PHONE_ALLOWLIST,
    });

    if (!eligibility.allowed) {
      res.status(403).json({error: eligibility.reason ?? 'Test unlock is not allowed.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const product = isValidClarityProduct(body.product) ? body.product : 'clarity_pack';

    const result = await createTestUnlockOrderAndEntitlement(decoded.uid, product);
    res.json({
      ok: true,
      matchedBy: eligibility.matchedBy,
      ...result,
    });
  });

  /**
   * POST /api/orders/live/create
   * Clearly marked stub for live Razorpay (PAYMENTS_MODE=live) — not implemented for MVP.
   */
  router.post('/orders/live/create', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const product = isValidClarityProduct(body.product) ? body.product : 'clarity_pack';

    try {
      createLiveRazorpayOrderStub({uid: decoded.uid, product});
    } catch (err) {
      res.status(501).json({
        error: err instanceof Error ? err.message : 'Live Razorpay is not enabled yet.',
        code: 'RAZORPAY_LIVE_NOT_IMPLEMENTED',
      });
    }
  });

  /**
   * POST /api/dev/grant-admin
   * Strictly dev/preview-only helper that elevates the currently signed-in test user to admin.
   * Disabled completely in production or non-preview hosts.
   */
  router.post('/dev/grant-admin', async (req, res) => {
    if (!isDevEnvironment() || !isPreviewOrDevHost(getEffectiveHostHeader(req))) {
      res.status(403).json({error: 'Dev admin grant is disabled outside preview/development.'});
      return;
    }

    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Sign in first before elevating your test account.'});
      return;
    }

    markDevAdminUid(decoded.uid);

    let customClaimsUpdated = false;
    let adminDocCreated = false;
    let iamNote: string | null = null;

    try {
      await getAuth(getAdminApp()).setCustomUserClaims(decoded.uid, {
        role: 'admin',
        admin: true,
      });
      customClaimsUpdated = true;
    } catch (err) {
      iamNote =
        err instanceof Error
          ? err.message
          : 'Firebase Auth Admin IAM not granted in preview; dev session elevation active.';
    }

    try {
      await getAdminDb().collection('admins').doc(decoded.uid).set(
        {
          uid: decoded.uid,
          role: 'admin',
          grantedAt: new Date().toISOString(),
        },
        {merge: true}
      );
      adminDocCreated = true;
    } catch {
      // Non-fatal in preview if Admin Firestore IAM is unavailable
    }

    res.json({
      ok: true,
      uid: decoded.uid,
      customClaimsUpdated,
      adminDocCreated,
      devMemoryAdminActive: true,
      iamNote,
    });
  });

  return router;
}
