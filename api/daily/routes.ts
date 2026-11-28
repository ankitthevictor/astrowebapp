import {Router} from 'express';
import type {ChartInput} from '../../src/types/chart.ts';
import {verifyBearerToken} from '../firebaseAdmin.ts';
import {normalizeSituation} from '../mockData.ts';
import {
  deleteUserDailyData,
  getDailyStatus,
  isValidMoodLabel,
  openOrGenerateDailyNote,
  saveDailyMood,
} from './service.ts';

export function createDailyRouter(): Router {
  const router = Router();

  /**
   * GET /api/daily-note/status
   * Returns today's IST cached note (if opened), today's mood, last 3 moods,
   * real IST streak, Mon-Sun week dots, and Day 7 Timing Check reward state.
   */
  router.get('/daily-note/status', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    try {
      const status = await getDailyStatus(decoded.uid);
      res.json(status);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load daily status.';
      res.status(500).json({error: message});
    }
  });

  /**
   * POST /api/daily-note/open
   * Generates today's IST note once on first open (cached in dailyNotes/{uid}_{yyyy-mm-dd}),
   * marks it read, and returns updated streak & week dots.
   */
  router.post('/daily-note/open', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const situation = normalizeSituation(body.situation);
      const contextAnswers = Array.isArray(body.contextAnswers)
        ? body.contextAnswers.filter((n): n is number => typeof n === 'number' && Number.isInteger(n))
        : undefined;
      const chartInput =
        body.chartInput && typeof body.chartInput === 'object'
          ? (body.chartInput as ChartInput)
          : undefined;

      const result = await openOrGenerateDailyNote({
        uid: decoded.uid,
        situation,
        contextAnswers,
        chartInput,
      });

      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to open today’s note.';
      res.status(400).json({error: message});
    }
  });

  /**
   * POST /api/daily-note/mood
   * Saves one-tap mood (Calm, Okay, Stretched, Low, Hopeful) into moods/{uid}_{yyyy-mm-dd}.
   */
  router.post('/daily-note/mood', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    if (!isValidMoodLabel(body.mood)) {
      res.status(400).json({
        error: 'Please pick one of: Calm, Okay, Stretched, Low, or Hopeful.',
      });
      return;
    }

    try {
      const result = await saveDailyMood(decoded.uid, body.mood);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save mood.';
      res.status(400).json({error: message});
    }
  });

  /**
   * DELETE /api/daily-note
   * Authenticated DPDP cleanup endpoint called during "Delete my data".
   */
  router.delete('/daily-note', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    await deleteUserDailyData(decoded.uid);
    res.json({ok: true});
  });

  return router;
}
