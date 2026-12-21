import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { RULES, authorize, canRemove, splitRemovable, canReorder, canSetRole, canPause, canMerge } from "./permissions.js";
import { ROOT } from "../utilities/config.js";

const host = { unique_id: `h`, user_name: `Host`, account_type: `host`, banned: 0 };
const guest = { unique_id: `g`, user_name: `Guest`, account_type: `user`, banned: 0 };
const stranger = { unique_id: `s`, user_name: null, account_type: `user`, banned: 0 };

const byAccess = access => Object.keys(RULES).filter(event => RULES[event].access === access);

describe(`authorize`, () => {
  it(`lets anyone, identified or not, use the open events`, () => {
    byAccess(`open`).forEach(event => {
      [host, guest, stranger, null].forEach(user => expect(authorize(event, user).ok).toBe(true));
    });
    expect(byAccess(`open`).sort()).toEqual(
      [`getupdate`, `identify`, `init`, `library:get`, `link:redeem`, `ping:check`, `speaker:ended`, `speaker:control`, `speaker:error`, `speaker:position`, `speaker:register`, `speaker:state`].sort()
    );
  });

  it(`lets identified users, host or guest, do the member events`, () => {
    byAccess(`member`).forEach(event => {
      expect(authorize(event, host).ok).toBe(true);
      expect(authorize(event, guest).ok).toBe(true);
    });
    expect(byAccess(`member`)).toEqual(
      expect.arrayContaining([`link:create`, `queue`, `queueMultiple`, `addToLibraryMultiple`, `playNext`, `playNextMultiple`, `play`, `pause`, `playpause`, `removeFromQueue`, `reorder`])
    );
  });

  it(`rejects member and host events from sockets that have not identified`, () => {
    [...byAccess(`member`), ...byAccess(`host`)].forEach(event => {
      [stranger, null].forEach(user => expect(authorize(event, user)).toMatchObject({ ok: false }));
    });
  });

  it(`reserves the host events for hosts with a message naming the action`, () => {
    expect(byAccess(`host`).sort()).toEqual(
      [`clearQueue`, `jumpTo`, `kickuser`, `nextTrack`, `prevTrack`, `repeat`, `scrub`, `settings:update`, `shuffle`, `speaker:select`, `user:merge`, `user:remove`, `user:setRole`, `user:unban`, `volume`].sort()
    );
    byAccess(`host`).forEach(event => {
      expect(authorize(event, host).ok).toBe(true);
      expect(authorize(event, guest)).toEqual({ ok: false, message: `Only hosts can ${RULES[event].action}` });
    });
    expect(authorize(`nextTrack`, guest).message).toBe(`Only hosts can skip tracks`);
  });

  it(`stops treating a banned host as a host`, () => {
    expect(authorize(`volume`, { ...host, banned: 1 }).ok).toBe(false);
  });

  it(`rejects events nobody has a rule for`, () => {
    expect(authorize(`dropTables`, host).ok).toBe(false);
  });

  it(`has a rule for every event server.js listens to`, () => {
    const source = fs.readFileSync(path.join(ROOT, `server.js`), `utf8`);
    const events = [...source.matchAll(/^ {2}on\(`([^`]+)`/gm)].map(match => match[1]);
    expect(events.length).toBeGreaterThan(20);
    events.forEach(event => expect(RULES[event], event).toBeDefined());
    Object.keys(RULES).forEach(event => expect(events, event).toContain(event));
  });
});

const item = (queueId, addedBy) => ({ queueId, addedBy });

describe(`canRemove`, () => {
  it(`lets guests remove their own songs only`, () => {
    expect(canRemove(guest, item(`1`, `g`)).ok).toBe(true);
    expect(canRemove(guest, item(`2`, `h`))).toEqual({ ok: false, message: `Only hosts can remove songs others added` });
    expect(canRemove(guest, item(`3`, null)).ok).toBe(false);
  });

  it(`lets hosts remove anything`, () => {
    expect(canRemove(host, item(`2`, `g`)).ok).toBe(true);
    expect(canRemove(host, item(`3`, null)).ok).toBe(true);
  });
});

describe(`splitRemovable`, () => {
  const items = [item(`1`, `g`), item(`2`, `h`), item(`3`, null), item(`4`, `g`)];

  it(`keeps a guest to their own songs and counts the rest`, () => {
    const { allowed, denied } = splitRemovable(guest, items);
    expect(allowed.map(it => it.queueId)).toEqual([`1`, `4`]);
    expect(denied).toBe(2);
  });

  it(`lets hosts remove everything`, () => {
    expect(splitRemovable(host, items)).toMatchObject({ denied: 0 });
    expect(splitRemovable(host, items).allowed).toHaveLength(4);
  });

  it(`uses the same access rule as the single removes`, () => {
    expect(RULES.removeFromQueueMultiple).toEqual(RULES.removeFromQueue);
    expect(RULES[`playlist:removeTracks`]).toEqual(RULES[`playlist:removeTrack`]);
  });
});

describe(`canReorder`, () => {
  const before = [item(`a`, `h`), item(`b`, `g`), item(`c`, `h`), item(`d`, `g`)];
  const order = ids => ids.map(id => before.find(it => it.queueId === id));

  it(`lets a guest move their own songs around`, () => {
    expect(canReorder(guest, before, order([`b`, `a`, `c`, `d`])).ok).toBe(true);
    expect(canReorder(guest, before, order([`a`, `c`, `d`, `b`])).ok).toBe(true);
    expect(canReorder(guest, before, order([`a`, `b`, `c`, `d`])).ok).toBe(true);
  });

  it(`rejects a guest moving someone else's song`, () => {
    expect(canReorder(guest, before, order([`c`, `b`, `a`, `d`]))).toEqual({
      ok: false,
      message: `Only hosts can reorder songs others added`
    });
  });

  it(`lets a host reorder anything`, () => {
    expect(canReorder(host, before, order([`d`, `c`, `b`, `a`])).ok).toBe(true);
  });
});

describe(`canSetRole`, () => {
  it(`allows promoting and demoting while another host remains`, () => {
    expect(canSetRole(guest, `host`, 1).ok).toBe(true);
    expect(canSetRole(host, `user`, 2).ok).toBe(true);
  });

  it(`refuses to demote the last host`, () => {
    expect(canSetRole(host, `user`, 1)).toEqual({ ok: false, message: `There must always be at least one host` });
  });

  it(`refuses unknown roles and people who have not joined`, () => {
    expect(canSetRole(guest, `admin`, 2).ok).toBe(false);
    expect(canSetRole(stranger, `host`, 2).ok).toBe(false);
    expect(canSetRole(null, `host`, 2).ok).toBe(false);
  });
});

describe(`canMerge`, () => {
  it(`takes two different people who have joined`, () => {
    expect(canMerge(guest, host).ok).toBe(true);
    expect(canMerge(guest, guest).ok).toBe(false);
    expect(canMerge(stranger, host).ok).toBe(false);
    expect(canMerge(guest, null).ok).toBe(false);
  });

  it(`refuses banned people on either side`, () => {
    const banned = { ...guest, unique_id: `b`, banned: 1 };
    expect(canMerge(banned, host)).toEqual({ ok: false, message: `Unban them first` });
    expect(canMerge(host, banned).ok).toBe(false);
  });
});

describe(`host:claim`, () => {
  it(`needs a profile but not the host role`, () => {
    expect(RULES[`host:claim`].access).toBe(`member`);
    expect(authorize(`host:claim`, null)).toEqual({ ok: false, message: `Set up your profile first` });
    expect(authorize(`host:claim`, { user_name: `Guest`, account_type: `user` }).ok).toBe(true);
  });
});

describe(`party feature events`, () => {
  it(`lets any identified user vote, react and paste links, but keeps settings for hosts`, () => {
    [`skip:vote`, `react`, `queueUrl`].forEach(event => {
      expect(RULES[event].access).toBe(`member`);
      expect(authorize(event, guest).ok).toBe(true);
      expect(authorize(event, stranger).ok).toBe(false);
    });
    expect(authorize(`settings:update`, guest)).toEqual({ ok: false, message: `Only hosts can change party settings` });
    expect(authorize(`settings:update`, host).ok).toBe(true);
  });
});

describe(`canPause`, () => {
  it(`always lets hosts play and pause`, () => {
    expect(canPause(host, false).ok).toBe(true);
    expect(canPause(host, true).ok).toBe(true);
  });

  it(`lets guests only when the host turned it on`, () => {
    expect(canPause(guest, false)).toEqual({ ok: false, message: `Only the host can pause right now` });
    expect(canPause(guest, undefined).ok).toBe(false);
    expect(canPause(guest, true).ok).toBe(true);
  });

  it(`does not treat a banned host as a host`, () => {
    expect(canPause({ ...host, banned: 1 }, false).ok).toBe(false);
  });
});
