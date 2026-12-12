import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": `application/json`, ...headers } });

const tokenBody = (n = 1) => ({ access_token: `token${n}`, expires_in: 3600 });
const trackBody = name => ({
  tracks: {
    items: [
      {
        id: `id-${name}`,
        name,
        artists: [{ name: `Artist` }],
        album: { name: `Album`, images: [{ url: `http://img` }] },
        duration_ms: 200000
      }
    ]
  }
});

let service;
let fetchMock;
let tokens;

// Answers token requests with numbered tokens and everything else with `api(url, token)`
const mockSpotify = api => {
  tokens = 0;
  fetchMock = vi.fn(async (url, options) => {
    if (String(url).includes(`/api/token`)) return json(tokenBody(++tokens));
    return api(String(url), options.headers.Authorization);
  });
  vi.stubGlobal(`fetch`, fetchMock);
};

const apiCalls = () => fetchMock.mock.calls.filter(([url]) => !String(url).includes(`/api/token`));

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: [`Date`] });
  vi.spyOn(console, `log`).mockImplementation(() => {});
  process.env.SPOTIFY_CLIENT_ID = `id`;
  process.env.SPOTIFY_CLIENT_SECRET = `secret`;
  service = await import(`./spotify-service.js`);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe(`spotify service`, () => {
  it(`shares one token request between concurrent searches`, async () => {
    mockSpotify(url => json(trackBody(new URL(url).searchParams.get(`q`))));
    await Promise.all(Array.from({ length: 10 }, (_, i) => service.search(`song ${i}`)));
    expect(tokens).toBe(1);
    expect(apiCalls()).toHaveLength(10);
  });

  it(`never runs more than two requests at once`, async () => {
    let running = 0;
    let peak = 0;
    mockSpotify(async url => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise(resolve => setTimeout(resolve, 5));
      running -= 1;
      return json(trackBody(new URL(url).searchParams.get(`q`)));
    });
    await Promise.all(Array.from({ length: 6 }, (_, i) => service.search(`song ${i}`)));
    expect(peak).toBe(2);
  });

  it(`pauses on a 429 until Retry-After has passed`, async () => {
    let limited = true;
    mockSpotify(() => (limited ? json({}, 429, { "Retry-After": `7` }) : json(trackBody(`ok`))));
    await expect(service.search(`first`)).rejects.toThrow(service.SpotifyCooldownError);
    const callsAfterLimit = fetchMock.mock.calls.length;

    limited = false;
    vi.setSystemTime(Date.now() + 5000);
    await expect(service.search(`second`)).rejects.toThrow(service.SpotifyCooldownError);
    expect(fetchMock.mock.calls).toHaveLength(callsAfterLimit);

    vi.setSystemTime(Date.now() + 3000);
    expect(await service.search(`second`)).toHaveLength(1);
  });

  it(`retries once with a new token after a 401`, async () => {
    mockSpotify((url, auth) => (auth === `Bearer token1` ? json({}, 401) : json(trackBody(`ok`))));
    expect(await service.search(`song`)).toHaveLength(1);
    expect(tokens).toBe(2);
    expect(apiCalls()).toHaveLength(2);
  });

  it(`gives up when the retry is also a 401`, async () => {
    mockSpotify(() => json({}, 401));
    await expect(service.search(`song`)).rejects.toThrow(`401`);
    expect(apiCalls()).toHaveLength(2);
  });

  it(`serves a repeated search from the cache`, async () => {
    mockSpotify(() => json(trackBody(`ok`)));
    await service.search(`Song`);
    const calls = fetchMock.mock.calls.length;
    expect(await service.search(`song `)).toHaveLength(1);
    expect(fetchMock.mock.calls).toHaveLength(calls);
  });

  it(`shares identical in-flight searches`, async () => {
    mockSpotify(() => json(trackBody(`ok`)));
    await Promise.all([service.search(`same`), service.search(` SAME`), service.search(`same`)]);
    expect(apiCalls()).toHaveLength(1);
  });

  it(`skips queries shorter than 3 characters`, async () => {
    mockSpotify(() => json(trackBody(`ok`)));
    expect(await service.search(` ab `)).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it(`looks an artist up once, then remembers misses too`, async () => {
    mockSpotify(() => json({ artists: { items: [] } }));
    expect(await service.attemptFindArtistImage(`Nobody`)).toBe(false);
    expect(await service.attemptFindArtistImage(`Nobody`)).toBe(false);
    expect(apiCalls()).toHaveLength(1);
  });

  it(`stores a found artist image and uses it before the API`, async () => {
    mockSpotify(() => json({ artists: { items: [{ id: `a1`, images: [{ url: `http://artist` }] }] } }));
    expect(await service.attemptFindArtistImage(`Someone`)).toBe(`http://artist`);
    const calls = fetchMock.mock.calls.length;
    expect(await service.attemptFindArtistImage(`Someone`)).toBe(`http://artist`);
    expect(fetchMock.mock.calls).toHaveLength(calls);
  });

  it(`turns itself off for an hour when the app owner has no premium`, async () => {
    const reason = `Active premium subscription required for the owner of the app`;
    mockSpotify(() => json({ error: { status: 403, message: reason } }, 403));
    await expect(service.search(`first`)).rejects.toThrow(reason);
    expect(service.status()).toEqual({ on: false, reason });
    const calls = fetchMock.mock.calls.length;

    await expect(service.search(`second`)).rejects.toThrow(service.SpotifyCooldownError);
    await expect(service.attemptFindArtistImage(`Someone`)).resolves.toBe(false);
    expect(fetchMock.mock.calls).toHaveLength(calls);
    expect(console.log.mock.calls.filter(([, ...rest]) => rest.join(` `).includes(`artist image lookup failed`))).toHaveLength(0);

    // Still off once the hour is up, until a call actually works again
    vi.setSystemTime(Date.now() + 3601 * 1000);
    expect(service.status()).toEqual({ on: false, reason });
  });

  it(`stays off until a call works, then turns on`, async () => {
    mockSpotify(url => json(trackBody(new URL(url).searchParams.get(`q`))));
    expect(service.status()).toMatchObject({ on: false });
    await service.probe();
    expect(service.status()).toEqual({ on: true });
  });

  it(`probes with a real call even when the search is cached`, async () => {
    mockSpotify(url => json(trackBody(new URL(url).searchParams.get(`q`))));
    await service.search(`spotify`);
    await service.probe();
    expect(apiCalls()).toHaveLength(2);
  });

  it(`treats other 403s as plain failures`, async () => {
    mockSpotify(() => json({ error: { message: `Forbidden` } }, 403));
    await expect(service.search(`first`)).rejects.toThrow(`403`);
    expect(service.status()).toMatchObject({ on: false, reason: expect.stringContaining(`Checking`) });
  });

  it(`explains when credentials are missing`, async () => {
    delete process.env.SPOTIFY_CLIENT_ID;
    expect(service.status()).toMatchObject({ on: false, reason: expect.stringContaining(`SPOTIFY_CLIENT_ID`) });
  });
});
