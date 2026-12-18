import { EventEmitter } from "node:events";
import { describe, it, expect, vi } from "vitest";
import { Playback } from "./playback.js";
import { QueueEngine } from "./queue-engine.js";

const socket = id => ({ id, emit: vi.fn() });
const make = () => {
  const cache = { ensure: vi.fn(), resolve: vi.fn(), prefetch: vi.fn(), setPinned: vi.fn() };
  return new Playback({ engine: new QueueEngine(), cache });
};

describe(`speakers`, () => {
  it(`makes the first speaker active and keeps later ones on standby`, () => {
    const player = make();
    const [a, b] = [socket(`a`), socket(`b`)];
    player.registerSpeaker(a, `Living room`);
    player.registerSpeaker(b, `TV`);
    expect(player.speaker.id).toBe(`a`);
    expect(player.state().speakers).toEqual([
      { id: `a`, name: `Living room`, kind: `browser`, active: true },
      { id: `b`, name: `TV`, kind: `browser`, active: false }
    ]);
    expect(player.state().speakerCount).toBe(2);
  });

  it(`announces a standby speaker joining`, () => {
    const player = make();
    player.registerSpeaker(socket(`a`), `A`);
    const changed = vi.fn();
    player.on(`change`, changed);
    player.registerSpeaker(socket(`b`), `B`);
    expect(changed).toHaveBeenCalled();
  });

  it(`switches the active speaker on select and pauses the old one`, () => {
    const player = make();
    const [a, b] = [socket(`a`), socket(`b`)];
    player.registerSpeaker(a, `A`);
    player.registerSpeaker(b, `B`);
    expect(player.selectSpeaker(`b`)).toBe(true);
    expect(player.speaker.id).toBe(`b`);
    expect(a.emit).toHaveBeenCalledWith(`speaker:pause`);
    expect(player.state().speaker).toBe(`B`);
  });

  it(`rejects selecting a speaker that is not connected`, () => {
    const player = make();
    player.registerSpeaker(socket(`a`), `A`);
    expect(player.selectSpeaker(`ghost`)).toBe(false);
    expect(player.speaker.id).toBe(`a`);
  });

  it(`falls back to the most recent speaker when the active one leaves`, () => {
    const player = make();
    ["a", "b", "c"].forEach(id => player.registerSpeaker(socket(id), id));
    player.removeSpeaker(`a`);
    expect(player.speaker.id).toBe(`c`);
    player.removeSpeaker(`c`);
    expect(player.speaker.id).toBe(`b`);
    player.removeSpeaker(`b`);
    expect(player.speaker).toBeNull();
  });

  it(`stays quiet when a non-speaker socket disconnects`, () => {
    const player = make();
    player.registerSpeaker(socket(`a`), `A`);
    const changed = vi.fn();
    player.on(`change`, changed);
    player.removeSpeaker(`guest`);
    expect(changed).not.toHaveBeenCalled();
  });

  it(`becomes active again when it is the only speaker`, () => {
    const player = make();
    player.registerSpeaker(socket(`a`), `A`);
    player.removeSpeaker(`a`);
    player.registerSpeaker(socket(`a2`), `A`);
    expect(player.speaker.id).toBe(`a2`);
  });
});

describe(`speaker kind`, () => {
  const makeTv = autoTv => {
    const cache = { ensure: vi.fn(), resolve: vi.fn(), prefetch: vi.fn(), setPinned: vi.fn() };
    return new Playback({ engine: new QueueEngine(), cache, autoTv });
  };

  it(`lets a TV take over from a browser speaker and passes kind through`, () => {
    const player = makeTv(true);
    const [a, tv] = [socket(`a`), socket(`tv`)];
    player.registerSpeaker(a, `Laptop`);
    player.registerSpeaker(tv, `TV`, `tv`);
    expect(player.speaker.id).toBe(`tv`);
    expect(a.emit).toHaveBeenCalledWith(`speaker:pause`);
    expect(player.state().speakers.map(s => s.kind)).toEqual([`browser`, `tv`]);
  });

  it(`keeps an active TV when a browser or another TV joins`, () => {
    const player = makeTv(true);
    player.registerSpeaker(socket(`tv`), `TV`, `tv`);
    player.registerSpeaker(socket(`b`), `Laptop`);
    player.registerSpeaker(socket(`tv2`), `TV 2`, `tv`);
    expect(player.speaker.id).toBe(`tv`);
  });

  it(`stays on standby when AUTO_SPEAKER_TV is off`, () => {
    const player = makeTv(false);
    player.registerSpeaker(socket(`a`), `Laptop`);
    player.registerSpeaker(socket(`tv`), `TV`, `tv`);
    expect(player.speaker.id).toBe(`a`);
  });
});

describe(`TV remote`, () => {
  const setup = () => {
    const cache = { ensure: vi.fn(), resolve: vi.fn(), prefetch: vi.fn(), setPinned: vi.fn() };
    const player = new Playback({ engine: new QueueEngine(), cache, autoTv: true });
    player.toggle = vi.fn();
    player.next = vi.fn();
    player.prev = vi.fn();
    return player;
  };

  it(`runs playpause, next and prev from the active TV`, () => {
    const player = setup();
    player.registerSpeaker(socket(`tv`), `TV`, `tv`);
    expect(player.control(`tv`, `playpause`)).toBe(true);
    expect(player.control(`tv`, `next`)).toBe(true);
    expect(player.control(`tv`, `prev`)).toBe(true);
    expect([player.toggle, player.next, player.prev].map(fn => fn.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it(`rejects unknown actions`, () => {
    const player = setup();
    player.registerSpeaker(socket(`tv`), `TV`, `tv`);
    expect(player.control(`tv`, `toString`)).toBe(false);
    expect(player.control(`tv`, `explode`)).toBe(false);
  });

  it(`rejects a browser speaker, a standby TV and strangers`, () => {
    const player = setup();
    player.registerSpeaker(socket(`b`), `Laptop`);
    player.registerSpeaker(socket(`tv`), `TV`, `tv`);
    player.selectSpeaker(`b`);
    expect(player.control(`b`, `next`)).toBe(false);
    expect(player.control(`tv`, `next`)).toBe(false);
    expect(player.control(`nobody`, `next`)).toBe(false);
    expect(player.next).not.toHaveBeenCalled();
  });
});

describe(`loudness and queue end`, () => {
  const setup = () => {
    const cache = {
      ensure: vi.fn(async () => ({ key: `k1`, path: `/f.m4a` })),
      resolve: vi.fn(async () => ({ key: `k1` })),
      prefetch: vi.fn(),
      setPinned: vi.fn()
    };
    const loudness = Object.assign(new EventEmitter(), { schedule: vi.fn(), gainFor: vi.fn(() => 0) });
    const player = new Playback({ engine: new QueueEngine(), cache, loudness });
    const speaker = socket(`s`);
    player.registerSpeaker(speaker, `S`);
    return { player, speaker, loudness };
  };
  const track = { ID: `a`, Type: `youtube`, Name: `A`, Length: 10 };
  const loadPayload = speaker => speaker.emit.mock.calls.findLast(([event]) => event === `speaker:load`)[1];

  it(`sends the measured gain with speaker:load and asks for a measurement`, async () => {
    const { player, speaker, loudness } = setup();
    loudness.gainFor.mockReturnValue(-4.5);
    const [item] = player.engine.addMany([track]);
    player.afterAdd([item]);
    await vi.waitFor(() => expect(loadPayload(speaker)).toMatchObject({ queueId: item.queueId, gainDb: -4.5 }));
    expect(loudness.schedule).toHaveBeenCalledWith(`k1`, `/f.m4a`);
  });

  it(`keeps the level steady when a measurement finishes mid-song`, async () => {
    const { player, speaker, loudness } = setup();
    const [item] = player.engine.addMany([track]);
    player.afterAdd([item]);
    await vi.waitFor(() => expect(loadPayload(speaker).gainDb).toBe(0));
    loudness.gainFor.mockReturnValue(3);
    loudness.emit(`measured`, { key: `other`, lufs: -17 });
    loudness.emit(`measured`, { key: `k1`, lufs: -17 });
    expect(speaker.emit.mock.calls.filter(([event]) => event === `speaker:gain`)).toEqual([]);
  });

  it(`announces the song that played last when the queue runs out`, async () => {
    const { player, speaker } = setup();
    const [item] = player.engine.addMany([track]);
    player.afterAdd([item]);
    await vi.waitFor(() => expect(loadPayload(speaker).queueId).toBe(item.queueId));
    const ended = vi.fn();
    player.on(`queueEnded`, ended);
    player.onEnded(`s`, { queueId: item.queueId });
    expect(ended).toHaveBeenCalledWith(item);
    expect(player.status).toBe(`ended`);
  });
});

describe(`speaker stalls`, () => {
  const track = { ID: `a`, Type: `youtube`, Name: `A`, Length: 10 };
  const setup = async () => {
    const cache = { ensure: vi.fn(async () => ({ key: `k1`, path: `/f.m4a` })), resolve: vi.fn(async () => ({ key: `k1` })), prefetch: vi.fn(), setPinned: vi.fn() };
    const player = new Playback({ engine: new QueueEngine(), cache });
    const speaker = socket(`s`);
    player.registerSpeaker(speaker, `PC`);
    const items = player.engine.addMany([track, { ...track, ID: `b` }]);
    player.afterAdd(items);
    await vi.waitFor(() => expect(player.status).toBe(`playing`));
    return { player, speaker, items };
  };

  it(`shows not playing while the speaker is stalled and playing again once it recovers`, async () => {
    const { player, items } = await setup();
    const changed = vi.fn();
    player.on(`change`, changed);
    player.onSpeakerState(`s`, { queueId: items[0].queueId, state: `stalled` });
    expect(player.state()).toMatchObject({ stalled: true, playing: false, status: `playing` });
    expect(player.wantsToPlay()).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
    player.onSpeakerState(`s`, { queueId: items[0].queueId, state: `stalled` });
    expect(changed).toHaveBeenCalledTimes(1);
    player.onSpeakerState(`s`, { queueId: items[0].queueId, state: `playing` });
    expect(player.state()).toMatchObject({ stalled: false, playing: true });
  });

  it(`ignores reports from other speakers, old songs and unknown states`, async () => {
    const { player, items } = await setup();
    player.onSpeakerState(`other`, { queueId: items[0].queueId, state: `stalled` });
    player.onSpeakerState(`s`, { queueId: items[1].queueId, state: `stalled` });
    player.onSpeakerState(`s`, { queueId: items[0].queueId, state: `bogus` });
    expect(player.state().stalled).toBe(false);
  });

  it(`clears a stall when the next song loads or someone pauses`, async () => {
    const { player, items } = await setup();
    player.onSpeakerState(`s`, { queueId: items[0].queueId, state: `stalled` });
    player.next();
    expect(player.state().stalled).toBe(false);
    player.onSpeakerState(`s`, { queueId: items[1].queueId, state: `stalled` });
    player.pause();
    expect(player.state()).toMatchObject({ stalled: false, playing: false });
  });
});

describe(`restore`, () => {
  const track = { ID: `a`, Type: `youtube`, Name: `A`, Length: 10 };
  const setup = () => {
    const cache = { ensure: vi.fn(async () => ({ key: `k1`, path: `/f.m4a` })), resolve: vi.fn(async () => ({ key: `k1` })), prefetch: vi.fn(), setPinned: vi.fn() };
    return new Playback({ engine: new QueueEngine(), cache });
  };

  it(`loads and plays a queue that was playing once a speaker connects`, async () => {
    const player = setup();
    player.engine.addMany([track]);
    player.restore({ positionMs: 4000, playing: true });
    expect(player.state()).toMatchObject({ status: `paused`, playing: false });
    const speaker = socket(`s`);
    player.registerSpeaker(speaker, `PC`);
    await vi.waitFor(() => expect(player.status).toBe(`playing`));
    expect(speaker.emit).toHaveBeenCalledWith(`speaker:load`, expect.objectContaining({ positionMs: 4000, autoplay: true }));
  });

  it(`stays paused for saves that were paused`, () => {
    const player = setup();
    player.engine.addMany([track]);
    player.restore({ positionMs: 4000 });
    expect(player.wantPlay).toBe(false);
  });
});
