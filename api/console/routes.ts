import {Router} from 'express';
import {
  isDevEnvironment,
  isGuideOrAdminToken,
  verifyBearerToken,
} from '../firebaseAdmin.ts';
import {SAFETY_LAB_CASES, runSafetyLabSuite} from './safetyLab.ts';
import {
  createRefundRequest,
  deleteAllUserAccountData,
  getClientDetail,
  getConsoleCounts,
  getDashboardMetrics,
  saveGuideNote,
  searchClients,
} from './service.ts';

export function createConsoleRouter(): Router {
  const router = Router();

  // =========================================================================
  // DPDP Complete Account Data Deletion (authenticated owner only)
  // =========================================================================

  router.delete('/account/data', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const result = await deleteAllUserAccountData(decoded.uid);
    res.json(result);
  });

  // =========================================================================
  // Console Home Counts (/api/console/counts) — guide/admin only
  // =========================================================================

  router.get('/console/counts', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const counts = await getConsoleCounts();
    res.json({counts});
  });

  // =========================================================================
  // Clients Directory & Detail (/api/console/clients*) — guide/admin only
  // =========================================================================

  router.get('/console/clients', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const clients = await searchClients(q);
    res.json({clients, total: clients.length});
  });

  router.get('/console/clients/:uid', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const uid = (req.params.uid ?? '').trim();
    if (!uid) {
      res.status(400).json({error: 'Client uid is required.'});
      return;
    }

    const detail = await getClientDetail(uid);
    if (!detail) {
      res.status(404).json({error: 'Client not found.'});
      return;
    }

    res.json(detail);
  });

  router.put('/console/clients/:uid/notes', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const uid = (req.params.uid ?? '').trim();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const note = typeof body.note === 'string' ? body.note : '';
    if (note.length > 2000) {
      res.status(400).json({error: 'Guide note must be 2000 characters or fewer.'});
      return;
    }

    const updatedBy =
      decoded?.email || decoded?.phone_number || decoded?.uid || 'dev_preview_guide';
    const result = await saveGuideNote(uid, note, updatedBy);
    res.json({ok: true, ...result});
  });

  router.post('/console/clients/:uid/refund-request', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const uid = (req.params.uid ?? '').trim();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const orderId = typeof body.orderId === 'string' ? body.orderId : null;
    const reason = typeof body.reason === 'string' ? body.reason : '';
    const recordedBy =
      decoded?.email || decoded?.phone_number || decoded?.uid || 'dev_preview_guide';

    const result = await createRefundRequest({uid, orderId, reason, recordedBy});
    res.json({ok: true, ...result});
  });

  // =========================================================================
  // Safety Lab (/api/console/safety*) — guide/admin only
  // =========================================================================

  router.get('/console/safety', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    res.json({cases: SAFETY_LAB_CASES, total: SAFETY_LAB_CASES.length});
  });

  router.post('/console/safety/run', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const report = await runSafetyLabSuite();
    res.json(report);
  });

  // =========================================================================
  // Dashboard Metrics (/api/console/dashboard) — guide/admin only
  // =========================================================================

  router.get('/console/dashboard', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const metrics = await getDashboardMetrics(new Date());
    res.json(metrics);
  });

  return router;
}
