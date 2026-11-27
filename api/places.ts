import type {Request, Response} from 'express';
import {searchSeededIndianCities} from '../data/indianCities.ts';
import type {BirthPlace} from '../src/types/divtara.ts';

const NOMINATIM_ORIGIN = 'https://nominatim.openstreetmap.org';
const NOMINATIM_PATH = '/search';
const MIN_NOMINATIM_INTERVAL_MS = 1000;

export interface RateLimiterDeps {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  minIntervalMs?: number;
}

/**
 * Serializes outgoing Nominatim requests so no more than 1 request per second
 * is ever dispatched across concurrent callers.
 */
export class NominatimRateLimiter {
  private lastCallAt = 0;
  private queue: Promise<void> = Promise.resolve();
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly minIntervalMs: number;

  constructor(deps: RateLimiterDeps = {}) {
    this.now = deps.now ?? (() => Date.now());
    this.sleep = deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.minIntervalMs = deps.minIntervalMs ?? MIN_NOMINATIM_INTERVAL_MS;
  }

  schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const current = this.now();
      const elapsed = current - this.lastCallAt;
      if (this.lastCallAt > 0 && elapsed < this.minIntervalMs) {
        await this.sleep(this.minIntervalMs - elapsed);
      }
      this.lastCallAt = this.now();
      return task();
    });

    this.queue = run.then(
      () => undefined,
      () => undefined
    );

    return run;
  }
}

interface NominatimItem {
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state_district?: string;
    state?: string;
    country?: string;
  };
}

export function mapNominatimResults(items: unknown): BirthPlace[] {
  if (!Array.isArray(items)) return [];
  const results: BirthPlace[] = [];

  for (const raw of items as NominatimItem[]) {
    const lat = Number(raw.lat);
    const lng = Number(raw.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;

    const addr = raw.address ?? {};
    const cityCandidate =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.municipality ||
      raw.name ||
      (raw.display_name ? raw.display_name.split(',')[0] : '');

    const city = String(cityCandidate || '').trim().slice(0, 100);
    if (!city) continue;

    const state = String(addr.state || addr.state_district || addr.county || '')
      .trim()
      .slice(0, 100);
    const country = String(addr.country || 'India').trim().slice(0, 60);

    results.push({
      city,
      state,
      country,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      source: 'nominatim',
    });
  }

  return results;
}

export interface PlacesSearchDeps {
  fetchImpl?: typeof fetch;
  rateLimiter?: NominatimRateLimiter;
}

const defaultRateLimiter = new NominatimRateLimiter();

export async function searchPlacesServer(
  rawQuery: string,
  deps: PlacesSearchDeps = {}
): Promise<BirthPlace[]> {
  const query = rawQuery.trim().slice(0, 80);
  if (query.length < 2) return [];

  const seeded: BirthPlace[] = searchSeededIndianCities(query, 8).map((c) => ({
    city: c.name,
    state: c.state,
    country: c.country,
    lat: c.lat,
    lng: c.lng,
    source: 'cities',
  }));

  if (seeded.length >= 4) {
    return seeded;
  }

  const fetchImpl = deps.fetchImpl ?? fetch;
  const rateLimiter = deps.rateLimiter ?? defaultRateLimiter;

  try {
    const nominatimResults = await rateLimiter.schedule(async () => {
      const target = new URL(NOMINATIM_PATH, NOMINATIM_ORIGIN);
      target.searchParams.set('format', 'jsonv2');
      target.searchParams.set('addressdetails', '1');
      target.searchParams.set('limit', '6');
      target.searchParams.set('q', query);

      const response = await fetchImpl(target.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'en',
          'User-Agent': 'DivtaraApp/1.0 (contact@divtara.app)',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) return [] as BirthPlace[];
      const json = (await response.json()) as unknown;
      return mapNominatimResults(json);
    });

    const deduped: BirthPlace[] = [...seeded];
    const keys = new Set(
      seeded.map((item) => `${item.city.toLowerCase()}|${item.state.toLowerCase()}`)
    );

    for (const item of nominatimResults) {
      const key = `${item.city.toLowerCase()}|${item.state.toLowerCase()}`;
      if (!keys.has(key)) {
        keys.add(key);
        deduped.push(item);
      }
      if (deduped.length >= 8) break;
    }

    return deduped;
  } catch {
    // Do not log birth place query (DPDP privacy); gracefully return seeded matches
    return seeded;
  }
}

export function createPlacesSearchHandler(deps: PlacesSearchDeps = {}) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 80) : '';
    if (query.length < 2) {
      res.json({places: []});
      return;
    }

    const places = await searchPlacesServer(query, deps);
    res.json({places});
  };
}
