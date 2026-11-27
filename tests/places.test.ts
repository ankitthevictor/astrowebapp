import {describe, expect, it, vi} from 'vitest';
import {
  NominatimRateLimiter,
  mapNominatimResults,
  searchPlacesServer,
} from '../api/places';
import {INDIAN_CITIES, searchSeededIndianCities} from '../data/indianCities';

describe('seeded Indian cities catalog', () => {
  it('contains major Indian cities with valid coordinates', () => {
    expect(INDIAN_CITIES.length).toBeGreaterThanOrEqual(80);
    for (const city of INDIAN_CITIES) {
      expect(city.lat).toBeGreaterThanOrEqual(-90);
      expect(city.lat).toBeLessThanOrEqual(90);
      expect(city.lng).toBeGreaterThanOrEqual(-180);
      expect(city.lng).toBeLessThanOrEqual(180);
      expect(city.searchName).toBe(city.name.toLowerCase());
    }
  });

  it('matches prefixes and common historical aliases', () => {
    const beng = searchSeededIndianCities('beng');
    expect(beng[0]?.name).toBe('Bengaluru');

    const bang = searchSeededIndianCities('bangalore');
    expect(bang[0]?.name).toBe('Bengaluru');

    const bombay = searchSeededIndianCities('bombay');
    expect(bombay[0]?.name).toBe('Mumbai');

    expect(searchSeededIndianCities('')).toEqual([]);
  });
});

describe('NominatimRateLimiter', () => {
  it('enforces at least 1000ms spacing between outgoing requests', async () => {
    let fakeTime = 10_000;
    const sleepCalls: number[] = [];
    const callTimestamps: number[] = [];

    const limiter = new NominatimRateLimiter({
      now: () => fakeTime,
      sleep: async (ms) => {
        sleepCalls.push(ms);
        fakeTime += ms;
      },
      minIntervalMs: 1000,
    });

    await Promise.all([
      limiter.schedule(async () => {
        callTimestamps.push(fakeTime);
        fakeTime += 100;
        return 1;
      }),
      limiter.schedule(async () => {
        callTimestamps.push(fakeTime);
        fakeTime += 250;
        return 2;
      }),
      limiter.schedule(async () => {
        callTimestamps.push(fakeTime);
        return 3;
      }),
    ]);

    expect(callTimestamps).toEqual([10_000, 11_000, 12_000]);
    expect(sleepCalls).toEqual([900, 750]);
  });
});

describe('searchPlacesServer & Nominatim fallback', () => {
  it('avoids calling Nominatim when seeded Indian cities already provide >= 4 matches', async () => {
    const fetchMock = vi.fn();
    const results = await searchPlacesServer('pur', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(results.length).toBeGreaterThanOrEqual(4);
    expect(results.every((r) => r.source === 'cities')).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to OpenStreetMap Nominatim for smaller towns and pins host', async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      const parsed = new URL(String(url));
      expect(parsed.origin).toBe('https://nominatim.openstreetmap.org');
      expect(parsed.pathname).toBe('/search');
      return {
        ok: true,
        json: async () => [
          {
            name: 'Coorg',
            lat: '12.4244',
            lon: '75.7382',
            address: {
              town: 'Madikeri',
              state: 'Karnataka',
              country: 'India',
            },
          },
        ],
      } as unknown as Response;
    });

    const limiter = new NominatimRateLimiter({
      minIntervalMs: 0,
    });

    const results = await searchPlacesServer('Madikeri', {
      fetchImpl: fetchMock as unknown as typeof fetch,
      rateLimiter: limiter,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results).toEqual([
      {
        city: 'Madikeri',
        state: 'Karnataka',
        country: 'India',
        lat: 12.4244,
        lng: 75.7382,
        source: 'nominatim',
      },
    ]);
  });

  it('handles Nominatim network failure gracefully without throwing', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('Network error');
    });
    const limiter = new NominatimRateLimiter({minIntervalMs: 0});
    const results = await searchPlacesServer('Bengaluru', {
      fetchImpl: fetchMock as unknown as typeof fetch,
      rateLimiter: limiter,
    });
    expect(results[0]?.city).toBe('Bengaluru');
  });

  it('ignores malformed Nominatim coordinates', () => {
    const mapped = mapNominatimResults([
      {name: 'Bad', lat: 'not-a-number', lon: '77.5'},
      {name: 'OutOfBounds', lat: '999', lon: '77.5'},
    ]);
    expect(mapped).toEqual([]);
  });
});
