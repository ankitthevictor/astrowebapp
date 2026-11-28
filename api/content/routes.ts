import {Router} from 'express';
import {CONTENT_COLLECTIONS, type ContentCollectionName} from '../../src/types/content.ts';
import {
  isAdminToken,
  isDevEnvironment,
  isGuideOrAdminToken,
  verifyBearerToken,
} from '../firebaseAdmin.ts';
import {
  CONTENT_CACHE_TTL_MS,
  getContentBundle,
  reloadContentCache,
  seedMissingContent,
  setContentRowStatus,
  upsertContentRow,
} from './store.ts';

const COLLECTION_SET = new Set<string>(CONTENT_COLLECTIONS);

function isValidCollection(name: string): name is ContentCollectionName {
  return COLLECTION_SET.has(name);
}

async function requireAdminOrDev(authHeader: string | undefined): Promise<boolean> {
  if (isDevEnvironment()) return true;
  const decoded = await verifyBearerToken(authHeader);
  return isAdminToken(decoded);
}

async function requireContentCollectionAccess(
  collection: string,
  authHeader: string | undefined
): Promise<boolean> {
  if (isDevEnvironment()) return true;
  const decoded = await verifyBearerToken(authHeader);
  if (collection === 'waTemplates') {
    return isGuideOrAdminToken(decoded);
  }
  return isAdminToken(decoded);
}

export function createContentRouter(): Router {
  const router = Router();

  /**
   * GET /api/admin/content/status
   * Returns collection counts, cache metadata, and storage mode (firestore vs memory).
   */
  router.get('/admin/content/status', async (req, res) => {
    if (!(await requireAdminOrDev(req.headers.authorization))) {
      res.status(403).json({error: 'Admin access required.'});
      return;
    }

    const state = await getContentBundle(false);
    const counts: Record<string, number> = {};
    for (const col of CONTENT_COLLECTIONS) {
      counts[col] = state.bundle[col].length;
    }

    res.json({
      collections: CONTENT_COLLECTIONS,
      counts,
      loadedAt: new Date(state.loadedAt).toISOString(),
      cacheTtlMs: CONTENT_CACHE_TTL_MS,
      storageMode: state.storageMode,
      lastFirestoreError: state.lastFirestoreError,
    });
  });

  /**
   * GET /api/admin/content/:collection
   * Lists all rows (DRAFT, ACTIVE, INACTIVE) for a content collection.
   */
  router.get('/admin/content/:collection', async (req, res) => {
    const {collection} = req.params;
    if (!(await requireContentCollectionAccess(collection, req.headers.authorization))) {
      res.status(403).json({error: 'Admin access required.'});
      return;
    }

    if (!isValidCollection(collection)) {
      res.status(404).json({error: `Unknown collection: ${collection}`});
      return;
    }

    const state = await getContentBundle(false);
    res.json({
      collection,
      rows: state.bundle[collection],
      loadedAt: new Date(state.loadedAt).toISOString(),
      storageMode: state.storageMode,
    });
  });

  /**
   * POST /api/admin/content/:collection
   * Creates or updates a row in a content collection with strict schema validation.
   */
  router.post('/admin/content/:collection', async (req, res) => {
    const {collection} = req.params;
    if (!(await requireContentCollectionAccess(collection, req.headers.authorization))) {
      res.status(403).json({error: 'Admin access required.'});
      return;
    }

    if (!isValidCollection(collection)) {
      res.status(404).json({error: `Unknown collection: ${collection}`});
      return;
    }

    try {
      const result = await upsertContentRow(collection, req.body);
      res.json({ok: true, ...result});
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid row payload.',
      });
    }
  });

  /**
   * PATCH /api/admin/content/:collection/:id/status
   * Updates row status (DRAFT | ACTIVE | INACTIVE) for quick activate/deactivate.
   */
  router.patch('/admin/content/:collection/:id/status', async (req, res) => {
    const {collection, id} = req.params;
    if (!(await requireContentCollectionAccess(collection, req.headers.authorization))) {
      res.status(403).json({error: 'Admin access required.'});
      return;
    }

    if (!isValidCollection(collection)) {
      res.status(404).json({error: `Unknown collection: ${collection}`});
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const rawStatus = typeof body.status === 'string' ? body.status.toUpperCase() : '';
    if (rawStatus !== 'DRAFT' && rawStatus !== 'ACTIVE' && rawStatus !== 'INACTIVE') {
      res.status(400).json({error: 'status must be DRAFT, ACTIVE, or INACTIVE.'});
      return;
    }

    try {
      const result = await setContentRowStatus(collection, id, rawStatus);
      res.json({ok: true, ...result});
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Row not found.',
      });
    }
  });

  /**
   * POST /api/admin/content/reload
   * Busts the 10-minute server content cache and reloads all 8 collections from Firestore.
   */
  router.post('/admin/content/reload', async (req, res) => {
    if (!(await requireAdminOrDev(req.headers.authorization))) {
      res.status(403).json({error: 'Admin access required.'});
      return;
    }

    const state = await reloadContentCache();
    const counts: Record<string, number> = {};
    for (const col of CONTENT_COLLECTIONS) {
      counts[col] = state.bundle[col].length;
    }

    res.json({
      ok: true,
      counts,
      loadedAt: new Date(state.loadedAt).toISOString(),
      storageMode: state.storageMode,
      lastFirestoreError: state.lastFirestoreError,
    });
  });

  /**
   * POST /api/admin/content/seed
   * Seeds any missing default rows (marked DRAFT) into Firestore.
   */
  router.post('/admin/content/seed', async (req, res) => {
    if (!(await requireAdminOrDev(req.headers.authorization))) {
      res.status(403).json({error: 'Admin access required.'});
      return;
    }

    const result = await seedMissingContent();
    res.json({ok: true, ...result});
  });

  return router;
}
