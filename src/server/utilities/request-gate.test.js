import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createRequestGate, CooldownError } from "./request-gate.js";

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": `application/json`, ...headers } });

beforeEach(() => {
  vi.spyOn(console, `log`).mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe(`request gate`, () => {
  it(`never runs more calls at once than its concurrency`, async () => {
    const gate = createRequestGate({ name: `test`, concurrency: 2 });
    let running = 0;
    let peak = 0;
    await Promise.all(
      Array.from({ length: 6 }, () =>
        gate.run(async () => {
          running += 1;
          peak = Math.max(peak, running);
          await new Promise(resolve => setTimeout(resolve, 5));
          running -= 1;
        })
      )
    );
    expect(peak).toBe(2);
    expect(gate.calls).toBe(6);
  });

  it(`spaces call starts by the minimum interval`, async () => {
    vi.useFakeTimers();
    const gate = createRequestGate({ name: `test`, concurrency: 5, minIntervalMs: 1000 });
    const starts = [];
    const calls = Array.from({ length: 3 }, () => gate.run(async () => starts.push(Date.now())));
    await vi.advanceTimersByTimeAsync(2500);
    await Promise.all(calls);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1000);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(1000);
  });

  it(`pauses everything after a 429 until Retry-After has passed`, async () => {
    vi.useFakeTimers({ toFake: [`Date`] });
    let limited = true;
    const fetchMock = vi.fn(async () => (limited ? json({}, 429, { "Retry-After": `7` }) : json({ ok: true })));
    vi.stubGlobal(`fetch`, fetchMock);
    const gate = createRequestGate({ name: `test` });

    await expect(gate.json(`http://x/a`)).rejects.toThrow(CooldownError);
    limited = false;
    vi.setSystemTime(Date.now() + 5000);
    await expect(gate.json(`http://x/b`)).rejects.toThrow(`retrying in 2s`);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 3000);
    expect(await gate.json(`http://x/b`)).toEqual({ ok: true });
  });

  it(`keeps a manual cooldown's reason until it ends`, () => {
    vi.useFakeTimers({ toFake: [`Date`] });
    const gate = createRequestGate({ name: `test` });
    gate.cooldown(3600, `no premium`);
    expect(gate.status()).toEqual({ cooldownS: 3600, reason: `no premium` });
    expect(() => gate.check()).toThrow(`no premium`);
    vi.setSystemTime(Date.now() + 3601 * 1000);
    expect(gate.status()).toEqual({ cooldownS: 0, reason: null });
  });

  it(`shares identical in-flight work`, async () => {
    const gate = createRequestGate({ name: `test` });
    const work = vi.fn(async () => `done`);
    const results = await Promise.all([gate.dedupe(`k`, work), gate.dedupe(`k`, work), gate.dedupe(`other`, work)]);
    expect(results).toEqual([`done`, `done`, `done`]);
    expect(work).toHaveBeenCalledTimes(2);
    await gate.dedupe(`k`, work);
    expect(work).toHaveBeenCalledTimes(3);
  });

  it(`sends the Macrobeat user agent and no extras`, async () => {
    const fetchMock = vi.fn(async () => json({}));
    vi.stubGlobal(`fetch`, fetchMock);
    await createRequestGate({ name: `test` }).fetch(`http://x`, { headers: { Authorization: `Bearer t` } });
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ "User-Agent": `Macrobeat/2.0`, Authorization: `Bearer t` });
  });

  it(`rejects non-OK responses from json()`, async () => {
    vi.stubGlobal(`fetch`, vi.fn(async () => json({}, 500)));
    await expect(createRequestGate({ name: `test` }).json(`http://x`)).rejects.toThrow(`test request failed: 500`);
  });
});
