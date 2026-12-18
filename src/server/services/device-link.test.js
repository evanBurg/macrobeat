import { describe, it, expect } from "vitest";
import { createDeviceLinks, ALPHABET, CODE_LENGTH, TTL_MS, EXPIRED, UNKNOWN, OWN_CODE, TOO_FAST, normalize } from "./device-link.js";

const setup = () => {
  const clock = { t: 1000 };
  const links = createDeviceLinks({ now: () => clock.t });
  return { clock, links };
};

describe(`device links`, () => {
  it(`issues 6 characters from an alphabet without lookalikes`, () => {
    const { links } = setup();
    const { code } = links.create(`a`);
    expect(code).toHaveLength(CODE_LENGTH);
    expect([...code].every(ch => ALPHABET.includes(ch))).toBe(true);
    expect(ALPHABET).not.toMatch(/[01OIL]/);
  });

  it(`expires after five minutes and says so`, () => {
    const { links, clock } = setup();
    const made = links.create(`a`);
    expect(made.expiresAt).toBe(1000 + TTL_MS);
    clock.t += TTL_MS;
    expect(links.redeem(made.code, `b`)).toEqual({ ok: false, message: EXPIRED });
  });

  it(`works once`, () => {
    const { links } = setup();
    const { code } = links.create(`a`);
    expect(links.redeem(code, `b`)).toEqual({ ok: true, ownerId: `a` });
    expect(links.redeem(code, `c`)).toEqual({ ok: false, message: UNKNOWN });
  });

  it(`replaces the old code when a new one is made`, () => {
    const { links } = setup();
    const first = links.create(`a`).code;
    const second = links.create(`a`).code;
    expect(links.redeem(first, `b`).ok).toBe(false);
    expect(links.redeem(second, `b`).ok).toBe(true);
  });

  it(`refuses your own code without using it up`, () => {
    const { links } = setup();
    const { code } = links.create(`a`);
    expect(links.redeem(code, `a`)).toEqual({ ok: false, message: OWN_CODE });
    expect(links.redeem(code, `b`).ok).toBe(true);
  });

  it(`ignores case and spacing when redeeming`, () => {
    const { links } = setup();
    const { code } = links.create(`a`);
    expect(links.redeem(` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)} `, `b`).ok).toBe(true);
    expect(normalize(null)).toBe(``);
  });

  it(`rate limits making and guessing codes`, () => {
    const { links } = setup();
    const results = Array.from({ length: 6 }, () => links.create(`a`));
    expect(results[5]).toEqual({ ok: false, message: TOO_FAST });
    const guesses = Array.from({ length: 9 }, () => links.redeem(`ZZZZZZ`, `b`));
    expect(guesses[8]).toEqual({ ok: false, message: TOO_FAST });
  });

  it(`forgets expired codes after a while`, () => {
    const { links, clock } = setup();
    const { code } = links.create(`a`);
    clock.t += 60 * 60 * 1000;
    links.create(`c`);
    expect(links.redeem(code, `b`)).toEqual({ ok: false, message: UNKNOWN });
  });
});
