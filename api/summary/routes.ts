import {Router} from 'express';
import type {SituationKey} from '../../src/types/divtara.ts';
import {verifyBearerToken} from '../firebaseAdmin.ts';
import {normalizeSituation} from '../mockData.ts';
import {
  deleteUserSummaryCache,
  generateFreeSummary,
  getSavedUserSummary,
  saveFeedbackRecord,
} from './service.ts';

function parseContextArray(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [0, 0, 0];
  return [0, 1, 2].map((i) => {
    const n = Number(raw[i]);
    return Number.isInteger(n) && n >= 0 && n <= 10 ? n : 0;
  });
}

export function createSummaryRouter(): Router {
  const router = Router();

  /**
   * GET /api/summary
   * Fetch cached Free Summary from summaries/{uid} for returning users.
   */
  router.get('/summary', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const summary = await getSavedUserSummary(decoded.uid);
    res.json({summary});
  });

  /**
   * POST /api/summary/generate
   * Runs chart engine -> Gemini pattern call -> validator -> saves summaries/{uid}.
   * Birth details stay strictly in POST JSON body (never logged or in URLs per DPDP).
   */
  router.post('/summary/generate', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;

    try {
      const situation: SituationKey = normalizeSituation(body.situation);
      const contextAnswers = parseContextArray(body.contextAnswers);
      const note = typeof body.note === 'string' ? body.note.slice(0, 90) : '';
      const forceRegenerate = body.forceRegenerate === true;

      const result = await generateFreeSummary({
        uid: decoded.uid,
        chartInput: {
          birthDate: String(body.birthDate ?? ''),
          birthTime:
            body.timeConfidence === 'unknown' || body.birthTime === null
              ? null
              : String(body.birthTime ?? ''),
          timeConfidence: body.timeConfidence as 'exact' | 'approximate' | 'unknown',
          lat: Number(body.lat),
          lng: Number(body.lng),
          ...(typeof body.asOfDate === 'string' && body.asOfDate.trim()
            ? {asOfDate: body.asOfDate.trim()}
            : {}),
        },
        situation,
        contextAnswers,
        note,
        forceRegenerate,
      });

      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to generate summary.',
      });
    }
  });

  /**
   * DELETE /api/summary
   * DPDP cleanup for summaries/{uid}.
   */
  router.delete('/summary', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    await deleteUserSummaryCache(decoded.uid);
    res.json({ok: true});
  });

  /**
   * POST /api/feedback
   * Saves "Yes, it fits" / "Not quite" + optional text to Firestore feedback/{id}.
   */
  router.post('/feedback', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const fit = body.fit === 'yes' || body.fit === 'no' ? body.fit : null;
    if (!fit) {
      res.status(400).json({error: 'fit must be "yes" or "no".'});
      return;
    }

    const situation = normalizeSituation(body.situation);
    const userStatus = typeof body.userStatus === 'string' ? body.userStatus : '';
    const comment = typeof body.comment === 'string' ? body.comment : '';
    const fitLine = typeof body.fitLine === 'string' ? body.fitLine : '';
    const summaryHeadline = typeof body.summaryHeadline === 'string' ? body.summaryHeadline : '';

    const result = await saveFeedbackRecord(decoded.uid, {
      situation,
      userStatus,
      fit,
      comment,
      fitLine,
      summaryHeadline,
    });

    res.json({ok: true, id: result.record.id, ...result});
  });

  return router;
}
