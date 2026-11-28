import {Router} from 'express';
import type {ChartInput} from '../../src/types/chart.ts';
import type {PackPlanContent, PackStatus} from '../../src/types/pack.ts';
import {
  isDevEnvironment,
  isGuideOrAdminToken,
  verifyBearerToken,
} from '../firebaseAdmin.ts';
import {normalizeSituation} from '../mockData.ts';
import {deleteUserOrdersAndEntitlements} from '../orders/service.ts';
import {
  EntitlementRequiredError,
  approvePack,
  deleteUserPacks,
  editPackInReview,
  generateClarityPack,
  getLatestUserPack,
  getPackById,
  listPacksForReview,
  sanitizePackForUser,
  sendBackPack,
  togglePackStepCompletion,
} from './service.ts';

const VALID_STATUS_FILTERS = new Set<PackStatus | 'all'>([
  'in_review',
  'changes_requested',
  'released',
  'all',
]);

export function createPacksRouter(): Router {
  const router = Router();

  /**
   * GET /api/packs/latest
   * Authenticated user's latest Clarity Pack (internal astroNotes & safetyFlags stripped).
   */
  router.get('/packs/latest', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const pack = await getLatestUserPack(decoded.uid);
    res.json({pack: pack ? sanitizePackForUser(pack) : null});
  });

  /**
   * POST /api/packs/generate
   * Runs the full server-only Clarity Pack pipeline after verifying entitlements/{uid}.
   * Saves packs/{id} with status "in_review".
   */
  router.post('/packs/generate', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;

    const chartInput: ChartInput = {
      birthDate: String(body.birthDate ?? ''),
      birthTime: typeof body.birthTime === 'string' ? body.birthTime : '',
      timeConfidence:
        body.timeConfidence === 'exact' ||
        body.timeConfidence === 'approximate' ||
        body.timeConfidence === 'unknown'
          ? body.timeConfidence
          : 'unknown',
      lat: Number(body.lat),
      lng: Number(body.lng),
    };

    const situation = normalizeSituation(body.situation);
    const contextAnswers = Array.isArray(body.contextAnswers)
      ? body.contextAnswers.map((v) => Number(v)).filter((n) => Number.isInteger(n))
      : [];
    const note = typeof body.note === 'string' ? body.note : '';
    const userName = typeof body.userName === 'string' ? body.userName : undefined;
    const userPhone =
      typeof decoded.phone_number === 'string'
        ? decoded.phone_number
        : typeof body.userPhone === 'string'
          ? body.userPhone
          : undefined;

    try {
      const result = await generateClarityPack({
        uid: decoded.uid,
        userName,
        userPhone,
        chartInput,
        situation,
        contextAnswers,
        note,
      });
      res.json({
        ok: true,
        pack: sanitizePackForUser(result.pack),
        persistedToFirestore: result.persistedToFirestore,
      });
    } catch (err) {
      if (err instanceof EntitlementRequiredError) {
        res.status(403).json({error: err.message});
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to generate Clarity Pack.';
      res.status(400).json({error: message});
    }
  });

  /**
   * PATCH /api/packs/:packId/steps
   * Allows the owner to tick/untick a step on their own released Clarity Pack.
   */
  router.patch('/packs/:packId/steps', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const stepIndex = Number(body.stepIndex);
    const done = Boolean(body.done);

    try {
      const result = await togglePackStepCompletion(
        decoded.uid,
        req.params.packId,
        stepIndex,
        done
      );
      res.json({
        ok: true,
        pack: sanitizePackForUser(result.pack),
        persistedToFirestore: result.persistedToFirestore,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update step.';
      const status = message.startsWith('Forbidden') ? 403 : 400;
      res.status(status).json({error: message});
    }
  });

  /**
   * DELETE /api/packs
   * Cleanup helper called during "Delete my data" to remove user's packs, orders, entitlements.
   */
  router.delete('/packs', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    await Promise.all([
      deleteUserPacks(decoded.uid),
      deleteUserOrdersAndEntitlements(decoded.uid),
    ]);
    res.json({ok: true});
  });

  // =========================================================================
  // Guide / Admin Review Console API (/api/console/*)
  // =========================================================================

  router.get('/console/packs', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'in_review';
    const statusFilter = VALID_STATUS_FILTERS.has(rawStatus as PackStatus | 'all')
      ? (rawStatus as PackStatus | 'all')
      : 'in_review';

    const packs = await listPacksForReview(statusFilter);
    res.json({
      packs,
      role: decoded ? (isGuideOrAdminToken(decoded) ? 'guide_or_admin' : 'dev_preview') : 'dev_preview',
    });
  });

  router.get('/console/packs/:packId', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const pack = await getPackById(req.params.packId);
    if (!pack) {
      res.status(404).json({error: 'Clarity Pack not found.'});
      return;
    }
    res.json({pack});
  });

  router.patch('/console/packs/:packId', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    try {
      const result = await editPackInReview(req.params.packId, {
        plan: (body.plan && typeof body.plan === 'object'
          ? body.plan
          : undefined) as Partial<PackPlanContent> | undefined,
        guideNotes: typeof body.guideNotes === 'string' ? body.guideNotes : undefined,
      });
      res.json({ok: true, ...result});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to save edits.'});
    }
  });

  router.post('/console/packs/:packId/approve', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const reviewerUid = decoded?.uid ?? 'dev_reviewer';

    try {
      const result = await approvePack(req.params.packId, reviewerUid, {
        plan: (body.plan && typeof body.plan === 'object'
          ? body.plan
          : undefined) as Partial<PackPlanContent> | undefined,
        guideNotes: typeof body.guideNotes === 'string' ? body.guideNotes : undefined,
      });
      res.json({ok: true, ...result});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Unable to approve pack.'});
    }
  });

  router.post('/console/packs/:packId/send-back', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const feedback = typeof body.feedback === 'string' ? body.feedback : '';
    const reviewerUid = decoded?.uid ?? 'dev_reviewer';

    try {
      const result = await sendBackPack(req.params.packId, reviewerUid, feedback);
      res.json({ok: true, ...result});
    } catch (err) {
      res
        .status(400)
        .json({error: err instanceof Error ? err.message : 'Unable to send pack back.'});
    }
  });

  return router;
}
