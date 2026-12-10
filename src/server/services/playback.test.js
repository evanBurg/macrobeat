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
