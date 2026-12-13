import { describe, it, expect, vi, afterEach } from "vitest";
import express from "express";
import { createParty } from "./party.js";
import partyroutes from "../routes/party-routes.js";

afterEach(() => vi.useRealTimers());

describe(`GET /api/party`, () => {
  it(`returns the join url, a QR svg, the host pin and the name`, async () => {
    const party = createParty({ getAddress: () => `192.168.1.9`, publicUrl: ``, port: 5173, name: `Friday` });
    const app = express();
    app.use(`/api`, partyroutes(party));
    const server = await new Promise(resolve => {
      const s = app.listen(0, () => resolve(s));
    });
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/party`);
    const body = await res.json();
    server.close();
    expect(Object.keys(body).sort()).toEqual([`friendlyUrl`, `hostPin`, `joinUrl`, `name`, `plex`, `qrSvg`]);
    expect(body.joinUrl).toBe(`http://192.168.1.9:5173/`);
    expect(body.hostPin).toBeNull();
    expect(body.name).toBe(`Friday`);
    expect(body.qrSvg).toMatch(/^<\?xml|^<svg/);
    expect(body.qrSvg).toContain(`</svg>`);
  });
});

describe(`party cache and watch`, () => {
  it(`caches until the address changes and reports the change`, async () => {
    vi.useFakeTimers();
    let address = `10.0.0.2`;
    const party = createParty({ getAddress: () => address, publicUrl: ``, port: 5000, name: `X` });
    const first = await party.info();
    expect(await party.info()).toBe(first);
    const onChange = vi.fn();
    const stop = party.watch(onChange, 1000);
    vi.advanceTimersByTime(3000);
    expect(onChange).not.toHaveBeenCalled();
    address = `192.168.0.4`;
    vi.advanceTimersByTime(1000);
    expect(onChange).toHaveBeenCalledWith(`http://192.168.0.4:5000/`);
    expect((await party.info()).joinUrl).toBe(`http://192.168.0.4:5000/`);
    stop();
  });
});
