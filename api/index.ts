import {Router} from 'express';
import type {PayItemKey, ReportKey} from '../src/types/divtara.ts';
import {
  ASK_QUESTIONS,
  PAYMENT_ITEMS,
  SITUATIONS,
  buildAskAnswer,
  buildBirthChartResponse,
  buildCallResponse,
  buildDailyPayload,
  buildDecisionSessionResponse,
  buildEngineResponse,
  buildGuideResponse,
  buildHomeResponse,
  buildOnboardingResponse,
  buildPlanResponse,
  buildProfileResponse,
  buildReportResponse,
  buildRetreatResponse,
  buildServicesResponse,
  normalizeContext,
  normalizeRange,
  normalizeSituation,
} from './mockData.ts';
import {createPlacesSearchHandler} from './places.ts';

const VALID_REPORTS = new Set<ReportKey>(['year', 'match', 'timing']);
const VALID_PAY_ITEMS = new Set<PayItemKey>(Object.keys(PAYMENT_ITEMS) as PayItemKey[]);

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function parseMood(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number.parseInt(String(raw), 10);
  return n === 0 || n === 1 || n === 2 ? n : null;
}

export function createApiRouter(): Router {
  const router = Router();

  router.get('/onboarding', (_req, res) => {
    res.json(buildOnboardingResponse());
  });

  router.get('/profile', (req, res) => {
    const sit = normalizeSituation(req.query.situation);
    const ctx = normalizeContext(sit, req.query.ctx);
    res.json(buildProfileResponse(sit, ctx));
  });

  router.post('/places/search', createPlacesSearchHandler());

  router.get('/home', (req, res) => {
    const sit = normalizeSituation(req.query.situation);
    const ctx = normalizeContext(sit, req.query.ctx);
    const range = normalizeRange(req.query.range);
    const mood = parseMood(req.query.mood);
    const name = sanitizeText(req.query.name, 20);
    res.json(buildHomeResponse(sit, ctx, range, mood, name || undefined));
  });

  router.get('/plan', (req, res) => {
    const sit = normalizeSituation(req.query.situation);
    const ctx = normalizeContext(sit, req.query.ctx);
    res.json(buildPlanResponse(sit, ctx));
  });

  router.get('/ask', (req, res) => {
    const sit = normalizeSituation(req.query.situation);
    res.json({
      situationLabel: SITUATIONS[sit].label,
      suggestions: ASK_QUESTIONS[sit],
    });
  });

  router.post('/ask', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const sit = normalizeSituation(body.situation);
    const ctx = normalizeContext(sit, body.ctx);
    const question = sanitizeText(body.question, 120);
    if (!question) {
      res.status(400).json({error: 'Question is required.'});
      return;
    }
    const rawIndex = typeof body.suggestionIndex === 'number' ? body.suggestionIndex : 0;
    const answer = buildAskAnswer(sit, ctx, rawIndex, question);
    res.json(answer);
  });

  router.get('/guide', (req, res) => {
    const sit = normalizeSituation(req.query.situation);
    const name = sanitizeText(req.query.name, 20);
    res.json(buildGuideResponse(sit, name || undefined));
  });

  router.get('/services', (_req, res) => {
    res.json(buildServicesResponse());
  });

  router.get('/chart', (_req, res) => {
    res.json(buildBirthChartResponse());
  });

  router.get('/today', (req, res) => {
    const sit = normalizeSituation(req.query.situation);
    const ctx = normalizeContext(sit, req.query.ctx);
    const mood = parseMood(req.query.mood);
    res.json(buildDailyPayload(sit, ctx, mood));
  });

  router.get('/engine', (_req, res) => {
    res.json(buildEngineResponse());
  });

  router.get('/reports/:reportKey', (req, res) => {
    const key = req.params.reportKey as ReportKey;
    if (!VALID_REPORTS.has(key)) {
      res.status(404).json({error: 'Report not found.'});
      return;
    }
    res.json(buildReportResponse(key));
  });

  router.get('/session', (req, res) => {
    const sit = normalizeSituation(req.query.situation);
    const ctx = normalizeContext(sit, req.query.ctx);
    res.json(buildDecisionSessionResponse(sit, ctx));
  });

  router.get('/retreat', (req, res) => {
    const name = sanitizeText(req.query.name, 20);
    res.json(buildRetreatResponse(name || undefined));
  });

  router.get('/call', (req, res) => {
    const sit = normalizeSituation(req.query.situation);
    res.json(buildCallResponse(sit));
  });

  router.get('/payments/items', (_req, res) => {
    res.json({items: PAYMENT_ITEMS});
  });

  router.post('/payments/confirm', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const item = body.item as PayItemKey;
    if (!VALID_PAY_ITEMS.has(item)) {
      res.status(400).json({error: 'Unknown item.'});
      return;
    }
    const method = typeof body.method === 'number' && body.method >= 0 && body.method <= 2 ? body.method : 0;
    const catalogItem = PAYMENT_ITEMS[item];
    res.json({
      ok: true,
      item,
      method,
      label: catalogItem.label,
      amount: catalogItem.amount,
    });
  });

  return router;
}
