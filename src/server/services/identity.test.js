import { describe, it, expect, beforeEach } from "vitest";
import { db } from "../models/db.js";
import { User } from "../models/index.js";
import { avatarPresets } from "../utilities/index.js";
import { parseIdentify, applyProfile, electHost } from "./identity.js";

const png = Buffer.concat([Buffer.from(`89504e470d0a1a0a`, `hex`), Buffer.alloc(20, 7)]);
const icon = `data:image/png;base64,${png.toString(`base64`)}`;

beforeEach(() => db.exec(`DELETE FROM users`));

describe(`first init`, () => {
  it(`gives a new user a random preset from the manifest and a version`, () => {
    const user = User.findOrCreate(`a`);
    expect(avatarPresets.findPreset(user.avatar_preset)).toBeDefined();
    expect(user.avatar_version).toBe(1);
    expect(user.account_type).toBe(`user`);
    expect(user.user_name).toBeNull();
  });

  it(`keeps the preset on later inits`, () => {
    const first = User.findOrCreate(`a`);
    expect(User.findOrCreate(`a`)).toMatchObject({ avatar_preset: first.avatar_preset, avatar_version: 1 });
  });

  it(`uses the random function so presets vary`, () => {
    const ids = new Set(Array.from({ length: 60 }, () => avatarPresets.randomPreset().id));
    expect(ids.size).toBeGreaterThan(5);
    expect(avatarPresets.randomPreset(() => 0).id).toBe(avatarPresets.manifest.avatars[0].id);
  });
});

describe(`parseIdentify`, () => {
  const preset = avatarPresets.manifest.avatars[0].id;

  it(`accepts just a name`, () => {
    expect(parseIdentify({ username: `  Ann ` })).toEqual({ name: `Ann`, image: null, preset: null });
  });

  it(`accepts a preset or an upload`, () => {
    expect(parseIdentify({ username: `Ann`, avatarPreset: preset }).preset.id).toBe(preset);
    expect(parseIdentify({ username: `Ann`, icon }).image.mime).toBe(`image/png`);
  });

  it(`explains every rejection`, () => {
    const error = data => parseIdentify(data).error;
    expect(error({})).toBe(`Pick a name`);
    expect(error({ username: `   ` })).toBe(`Pick a name`);
    expect(error({ username: 3 })).toBe(`Pick a name`);
    expect(error({ username: `x`.repeat(41) })).toMatch(/at most 40/);
    expect(parseIdentify({ username: `x`.repeat(40) }).error).toBeUndefined();
    expect(error({ username: `Ann`, icon: `data:text/html;base64,PGI+` })).toMatch(/Profile picture/);
    expect(error({ username: `Ann`, avatarPreset: `nope` })).toMatch(/doesn't exist/);
    expect(error({ username: `Ann`, avatarPreset: preset, icon })).toMatch(/not both/);
  });
});

describe(`applyProfile`, () => {
  it(`keeps the existing avatar when only a name is sent`, () => {
    const before = User.findOrCreate(`a`);
    const after = applyProfile(`a`, parseIdentify({ username: `Ann` }));
    expect(after).toMatchObject({ user_name: `Ann`, avatar_preset: before.avatar_preset, avatar_version: before.avatar_version });
  });

  it(`clears the upload when a preset is chosen and bumps the version`, () => {
    User.findOrCreate(`a`);
    applyProfile(`a`, parseIdentify({ username: `Ann`, icon }));
    expect(User.getAvatar(`a`).avatar).not.toBeNull();
    const id = avatarPresets.manifest.avatars[3].id;
    const after = applyProfile(`a`, parseIdentify({ username: `Ann`, avatarPreset: id }));
    expect(after).toMatchObject({ avatar_preset: id, avatar_version: 3 });
    expect(User.getAvatar(`a`).avatar).toBeNull();
  });

  it(`clears the preset when a picture is uploaded and bumps the version`, () => {
    User.findOrCreate(`a`);
    const after = applyProfile(`a`, parseIdentify({ username: `Ann`, icon }));
    expect(after).toMatchObject({ avatar_preset: null, avatar_version: 2 });
    expect(Buffer.from(User.getAvatar(`a`).avatar).equals(png)).toBe(true);
  });
});

describe(`host election`, () => {
  const join = (id, name) => electHost(applyProfile(id, parseIdentify({ username: name })));

  it(`makes the first person to identify the host`, () => {
    User.findOrCreate(`a`);
    User.findOrCreate(`b`);
    expect(join(`a`, `Ann`).account_type).toBe(`host`);
    expect(join(`b`, `Bob`).account_type).toBe(`user`);
    expect(User.countHosts()).toBe(1);
  });

  it(`does not make people who merely init a host`, () => {
    User.findOrCreate(`a`);
    expect(User.countHosts()).toBe(0);
  });

  it(`elects the next person to identify when no host is left`, () => {
    User.findOrCreate(`a`);
    User.findOrCreate(`b`);
    join(`a`, `Ann`);
    User.setRole(`a`, `user`);
    expect(join(`b`, `Bob`).account_type).toBe(`host`);
  });

  it(`does not count a banned host, and never elects a banned user`, () => {
    User.findOrCreate(`a`);
    User.findOrCreate(`b`);
    join(`a`, `Ann`);
    User.setBanned(`a`, true);
    expect(User.countHosts()).toBe(0);
    expect(join(`b`, `Bob`).account_type).toBe(`host`);
    expect(electHost(User.setBanned(`a`, true)).account_type).toBe(`host`);
    User.setRole(`b`, `user`);
    expect(electHost(User.findUser(`a`)).account_type).toBe(`host`);
  });

  it(`leaves existing hosts alone`, () => {
    User.findOrCreate(`a`);
    User.findOrCreate(`b`);
    join(`a`, `Ann`);
    expect(join(`a`, `Ann again`).account_type).toBe(`host`);
    expect(User.countHosts()).toBe(1);
  });
});

describe(`kick and ban`, () => {
  it(`bans and unbans`, () => {
    User.findOrCreate(`a`);
    expect(User.setBanned(`a`, true).banned).toBe(1);
    expect(User.setBanned(`a`, false).banned).toBe(0);
  });

  it(`lists everyone who has a name with role, ban and last seen`, () => {
    User.findOrCreate(`a`);
    User.findOrCreate(`b`);
    applyProfile(`a`, parseIdentify({ username: `Ann` }));
    User.setBanned(`a`, true);
    User.touch(`a`);
    const list = User.listAll();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: `a`, name: `Ann`, role: `user`, banned: true });
    expect(Object.keys(list[0]).sort()).toEqual([`avatarPreset`, `avatarVersion`, `banned`, `id`, `lastSeen`, `name`, `role`]);
    expect(list[0].lastSeen).toBeGreaterThan(0);
  });
});

describe(`retired presets`, () => {
  it(`users on a face that no longer exists get a current one`, () => {
    User.findOrCreate(`retired-face`);
    db.prepare(`UPDATE users SET avatar_preset = 'lorelei-old-gone' WHERE unique_id = 'retired-face'`).run();
    const before = User.findUser(`retired-face`).avatar_version;
    expect(User.reassignRetiredPresets(avatarPresets.findPreset, () => avatarPresets.manifest.avatars[0])).toBeGreaterThanOrEqual(1);
    const user = User.findUser(`retired-face`);
    expect(user.avatar_preset).toBe(avatarPresets.manifest.avatars[0].id);
    expect(user.avatar_version).toBe(before + 1);
    expect(User.reassignRetiredPresets(avatarPresets.findPreset, avatarPresets.randomPreset)).toBe(0);
  });
});
