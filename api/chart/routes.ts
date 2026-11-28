import {Router} from 'express';
import {
  deleteUserChartCache,
  getCachedUserChart,
  isAdminToken,
  saveUserChartCache,
  verifyBearerToken,
} from './cache.ts';
import {toIsoDate} from './constants.ts';
import {buildChartInputHash, computeChart, runSelfCheck, validateChartInput} from './engine.ts';

function isDevEnvironment(): boolean {
  return process.env.NODE_ENV !== 'production';
}

export function createChartRouter(): Router {
  const router = Router();

  /**
   * POST /api/chart/compute
   * Authenticated endpoint for computing & caching a user's birth chart in Firestore charts/{uid}.
   * Birth data is strictly sent in the POST body (never logged or placed in URLs per DPDP).
   */
  router.post('/chart/compute', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    try {
      const input = validateChartInput(req.body);
      const asOfDay = input.asOfDate
        ? toIsoDate(new Date(input.asOfDate))
        : toIsoDate(new Date());
      const inputHash = buildChartInputHash(input, asOfDay);

      const cached = await getCachedUserChart(decoded.uid, inputHash);
      if (cached) {
        res.json({
          chart: cached.chart,
          cached: true,
          cacheSource: cached.source,
        });
        return;
      }

      const chart = computeChart(input);
      const {persistedToFirestore} = await saveUserChartCache(decoded.uid, chart);

      res.json({
        chart,
        cached: false,
        cacheSource: persistedToFirestore ? 'firestore' : 'memory',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid chart parameters.';
      res.status(400).json({error: message});
    }
  });

  /**
   * DELETE /api/chart/cache
   * Authenticated DPDP cleanup endpoint called during "Delete my data".
   */
  router.delete('/chart/cache', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    await deleteUserChartCache(decoded.uid);
    res.json({ok: true});
  });

  /**
   * POST /api/admin/chart/compute
   * Admin-only chart inspection endpoint (also allowed in development preview).
   */
  router.post('/admin/chart/compute', async (req, res) => {
    if (!isDevEnvironment()) {
      const decoded = await verifyBearerToken(req.headers.authorization);
      if (!isAdminToken(decoded)) {
        res.status(403).json({error: 'Admin access required.'});
        return;
      }
    }

    try {
      const input = validateChartInput(req.body);
      const chart = computeChart(input);
      res.json({chart});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid chart parameters.';
      res.status(400).json({error: message});
    }
  });

  /**
   * POST /api/admin/chart/self-check
   * Admin-only 200-chart randomized invariant checker (also allowed in development preview).
   */
  router.post('/admin/chart/self-check', async (req, res) => {
    if (!isDevEnvironment()) {
      const decoded = await verifyBearerToken(req.headers.authorization);
      if (!isAdminToken(decoded)) {
        res.status(403).json({error: 'Admin access required.'});
        return;
      }
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const rawCount = typeof body.count === 'number' ? body.count : 200;
    const count = Math.min(200, Math.max(1, Math.trunc(rawCount)));
    const report = runSelfCheck(count);
    res.json(report);
  });

  return router;
}
