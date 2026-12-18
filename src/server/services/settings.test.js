import { describe, it, expect, beforeEach } from "vitest";
import { all, get, validate, update, SCHEMA } from "./settings.js";
import { authorize } from "./permissions.js";
import { resetDb } from "./test-helpers.js";

beforeEach(resetDb);

describe(`settings`, () => {
  it(`starts with the typed defaults`, () => {
    expect(all()).toEqual({
      fairQueue: false,
      voteSkip: true,
      voteSkipPercent: 50,
      voteSkipMin: 2,
      playNextLimit: false,
      playNextLimitCount: 2,
      playNextLimitMinutes: 30,
      lyrics: false,
      autoplaySimilar: false,
      normalizeVolume: true,
      blockDuplicates: true,
      showJoinUrl: false,
      chatOnTv: true,
      guestsCanPause: false
    });
  });

  it(`stores an update and returns every setting`, () => {
    const result = update({ key: `fairQueue`, value: true });
    expect(result).toMatchObject({ ok: true, key: `fairQueue`, value: true });
    expect(result.settings.fairQueue).toBe(true);
    expect(get(`fairQueue`)).toBe(true);
    update({ key: `voteSkipPercent`, value: 65 });
    expect(get(`voteSkipPercent`)).toBe(65);
    update({ key: `fairQueue`, value: false });
    expect(get(`fairQueue`)).toBe(false);
  });

  it(`rejects unknown keys and wrongly typed values`, () => {
    expect(validate({ key: `nope`, value: true }).ok).toBe(false);
    expect(validate({ key: `__proto__`, value: true }).ok).toBe(false);
    expect(validate({ key: `toString`, value: true }).ok).toBe(false);
    [`yes`, 1, null, undefined, {}].forEach(value => expect(validate({ key: `lyrics`, value }).ok, String(value)).toBe(false));
    [`60`, true, 60.5, NaN, Infinity].forEach(value => expect(validate({ key: `voteSkipPercent`, value }).ok, String(value)).toBe(false));
    [null, undefined, `x`, []].forEach(data => expect(validate(data).ok).toBe(false));
  });

  it(`enforces the numeric range and step`, () => {
    const percent = value => validate({ key: `voteSkipPercent`, value }).ok;
    expect([10, 15, 50, 95, 100].map(percent)).toEqual([true, true, true, true, true]);
    expect([5, 0, 101, 105, 12, 51, -10].map(percent)).toEqual([false, false, false, false, false, false, false]);
    const min = value => validate({ key: `voteSkipMin`, value }).ok;
    expect([1, 2, 20].map(min)).toEqual([true, true, true]);
    expect([0, 21, 1.5].map(min)).toEqual([false, false, false]);
    expect(validate({ key: `voteSkipMin`, value: 99 }).message).toMatch(/1 to 20/);
  });

  it(`does not store anything on a rejected update`, () => {
    update({ key: `lyrics`, value: `maybe` });
    update({ key: `voteSkipMin`, value: 50 });
    expect(get(`lyrics`)).toBe(false);
    expect(get(`voteSkipMin`)).toBe(2);
  });

  it(`falls back to the default when a stored value is no longer valid`, async () => {
    const { PartySettings } = await import(`../models/index.js`);
    PartySettings.set(`voteSkipPercent`, 7);
    expect(get(`voteSkipPercent`)).toBe(SCHEMA.voteSkipPercent.default);
  });

  it(`is changed by hosts only`, () => {
    const host = { unique_id: `h`, user_name: `H`, account_type: `host`, banned: 0 };
    const guest = { unique_id: `g`, user_name: `G`, account_type: `user`, banned: 0 };
    expect(authorize(`settings:update`, host).ok).toBe(true);
    expect(authorize(`settings:update`, guest).ok).toBe(false);
  });
});
