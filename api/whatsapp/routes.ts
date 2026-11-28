import {Router} from 'express';
import type {WaQueueStatus} from '../../src/types/ops.ts';
import {
  isDevEnvironment,
  isGuideOrAdminToken,
  verifyBearerToken,
} from '../firebaseAdmin.ts';
import {runWaQueueJob} from './job.ts';
import {listWaQueue, markWaQueueSent, skipWaQueueItem} from './service.ts';

const VALID_WA_STATUS = new Set<WaQueueStatus | 'all'>(['pending', 'sent', 'skipped', 'all']);

export function createWhatsappRouter(): Router {
  const router = Router();

  router.get('/console/whatsapp', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'pending';
    const statusFilter = VALID_WA_STATUS.has(rawStatus as WaQueueStatus | 'all')
      ? (rawStatus as WaQueueStatus | 'all')
      : 'pending';

    const items = await listWaQueue(statusFilter);
    res.json({items, status: statusFilter});
  });

  router.post('/console/whatsapp/:itemId/sent', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    try {
      const actor = decoded?.uid ?? 'dev_ops';
      const result = await markWaQueueSent(req.params.itemId, actor);
      res.json({ok: true, ...result});
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Unable to mark item sent.',
      });
    }
  });

  router.post('/console/whatsapp/:itemId/skip', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    try {
      const actor = decoded?.uid ?? 'dev_ops';
      const result = await skipWaQueueItem(req.params.itemId, actor);
      res.json({ok: true, ...result});
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Unable to skip item.',
      });
    }
  });

  /**
   * POST /api/console/whatsapp/scan-due
   * Lets an authorized guide/admin manually trigger the due reminders & check-ins scan from the console.
   */
  router.post('/console/whatsapp/scan-due', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!isGuideOrAdminToken(decoded) && !isDevEnvironment()) {
      res.status(403).json({error: 'Guide or admin role required.'});
      return;
    }

    const summary = await runWaQueueJob(new Date());
    res.json({ok: true, summary});
  });

  return router;
}
