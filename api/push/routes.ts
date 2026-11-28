import {Router} from 'express';
import {verifyBearerToken} from '../firebaseAdmin.ts';
import {runWaQueueJob} from '../whatsapp/job.ts';
import {
  deleteUserFcmTokens,
  getPushClientConfig,
  saveUserFcmToken,
  sendDailyNotePushJob,
  verifyJobSecret,
} from './service.ts';

export function createPushRouter(): Router {
  const router = Router();

  /**
   * GET /api/push/config
   * Returns whether FCM Web Push is enabled (true only when FCM_VAPID_KEY is set).
   */
  router.get('/push/config', (_req, res) => {
    res.json(getPushClientConfig());
  });

  /**
   * POST /api/push/tokens
   * Saves the authenticated user's FCM token to users/{uid}/fcmTokens/{tokenId}.
   */
  router.post('/push/tokens', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const token = typeof body.token === 'string' ? body.token : '';
    const userAgent =
      typeof body.userAgent === 'string'
        ? body.userAgent
        : typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : '';

    try {
      const result = await saveUserFcmToken(decoded.uid, token, userAgent);
      res.json({ok: true, ...result});
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save notification token.',
      });
    }
  });

  /**
   * DELETE /api/push/tokens
   * Removes the authenticated user's FCM tokens during "Delete my data".
   */
  router.delete('/push/tokens', async (req, res) => {
    const decoded = await verifyBearerToken(req.headers.authorization);
    if (!decoded) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    await deleteUserFcmTokens(decoded.uid);
    res.json({ok: true});
  });

  // =========================================================================
  // Scheduled Jobs protected by X-Job-Secret header (process.env.JOB_SECRET)
  // =========================================================================

  /**
   * POST /api/jobs/daily-push
   * Intended to run daily at 8:00 AM IST via Cloud Scheduler.
   * Sends FCM message "Your note for today is ready" to all opted-in tokens.
   */
  router.post('/jobs/daily-push', async (req, res) => {
    const check = verifyJobSecret(req.headers['x-job-secret']);
    if (!check.ok) {
      res.status(check.statusCode).json({error: check.error});
      return;
    }

    const result = await sendDailyNotePushJob();
    res.json({ok: true, ...result});
  });

  /**
   * POST /api/jobs/wa-queue
   * Intended to run every 30 minutes via Cloud Scheduler (Asia/Kolkata).
   * Enqueues 2-hour call reminders and day-7 / day-30 post-release check-ins idempotently.
   */
  router.post('/jobs/wa-queue', async (req, res) => {
    const check = verifyJobSecret(req.headers['x-job-secret']);
    if (!check.ok) {
      res.status(check.statusCode).json({error: check.error});
      return;
    }

    const summary = await runWaQueueJob(new Date());
    res.json({ok: true, summary});
  });

  return router;
}
