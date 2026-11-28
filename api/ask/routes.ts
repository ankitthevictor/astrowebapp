import {Router} from 'express';
import type {ChartInput} from '../../src/types/chart.ts';
import {verifyBearerToken} from '../firebaseAdmin.ts';
import {normalizeSituation} from '../mockData.ts';
import {
  MAX_ASK_QUESTION_LENGTH,
  deleteUserAsks,
  getAskState,
  submitAskQuestion,
} from './service.ts';

export function createAskRouter(): Router {
  const router = Router();

  /**
   * GET /api/ask/state
   * Authenticated endpoint returning today's IST free quota status, suggestions, and Ask history.
   */
  router.get('/ask/state', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    try {
      const situation = normalizeSituation(req.query.situation);
      const state = await getAskState(decoded.uid, situation);
      res.json(state);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load Ask state.';
      res.status(500).json({error: message});
    }
  });

  /**
   * POST /api/ask/question
   * Authenticated Step 10 Ask pipeline:
   * - Max 280 chars
   * - Same-day normalized cache hit
   * - Topic & off-topic classifier (off-topic returns kind redirect without consuming quota)
   * - 1 free question per IST day quota enforcement
   * - Grounded 3-part Gemini flash-lite answer saved to asks/{id}
   */
  router.post('/ask/question', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const rawQuestion = typeof body.question === 'string' ? body.question.trim() : '';
    if (!rawQuestion) {
      res.status(400).json({error: 'Please write a question first.'});
      return;
    }
    if (rawQuestion.length > MAX_ASK_QUESTION_LENGTH) {
      res.status(400).json({
        error: `Questions can be up to ${MAX_ASK_QUESTION_LENGTH} characters.`,
      });
      return;
    }

    try {
      const situation = normalizeSituation(body.situation);
      const contextAnswers = Array.isArray(body.contextAnswers)
        ? body.contextAnswers.filter((n): n is number => typeof n === 'number' && Number.isInteger(n))
        : undefined;
      const chartInput =
        body.chartInput && typeof body.chartInput === 'object'
          ? (body.chartInput as ChartInput)
          : undefined;
      const note = typeof body.note === 'string' ? body.note.slice(0, 120) : undefined;

      const result = await submitAskQuestion({
        uid: decoded.uid,
        question: rawQuestion,
        situation,
        contextAnswers,
        chartInput,
        note,
      });

      if (result.quotaExceeded) {
        res.status(429).json(result);
        return;
      }

      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to answer your question right now.';
      res.status(400).json({error: message});
    }
  });

  /**
   * DELETE /api/ask
   * Authenticated DPDP cleanup endpoint called during "Delete my data".
   */
  router.delete('/ask', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    await deleteUserAsks(decoded.uid);
    res.json({ok: true});
  });

  return router;
}
