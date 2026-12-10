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
      { id: `a`, name: `Living room`, active: true },
      { id: `b`, name: `TV`, active: false }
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
