import { describe, it, expect, vi, beforeEach } from "vitest";

const publish = vi.fn(() => ({ on: vi.fn() }));
const unpublishAll = vi.fn(cb => cb?.());
const destroy = vi.fn();
vi.mock(`bonjour-service`, () => ({ Bonjour: vi.fn(function () {
    return { publish, unpublishAll, destroy };
  }) }));

const { advertise, hostName, friendlyUrl } = await import(`./mdns.js`);

beforeEach(() => vi.clearAllMocks());

describe(`advertise`, () => {
  it(`publishes _macrobeat._tcp on the real port with path and version`, () => {
    const stop = advertise({ name: `Party`, port: 5000, version: `2.0.0`, enabled: true, host: `macrobeat.local` });
    expect(publish).toHaveBeenCalledWith({ name: `Party`, type: `macrobeat`, protocol: `tcp`, port: 5000, host: `macrobeat.local`, txt: { path: `/tv`, version: `2.0.0` } });
    stop();
    expect(unpublishAll).toHaveBeenCalled();
    expect(destroy).toHaveBeenCalled();
  });

  it(`does nothing when disabled`, () => {
    advertise({ enabled: false })();
    expect(publish).not.toHaveBeenCalled();
  });

  it(`only logs when publishing fails`, () => {
    publish.mockImplementationOnce(() => {
      throw new Error(`no multicast`);
    });
    expect(() => advertise({ enabled: true, port: 5000 })).not.toThrow();
  });
});

describe(`advertise when the name is taken`, () => {
  it(`moves to the next name, and stays put once it is up`, () => {
    vi.useFakeTimers();
    const handlers = [];
    publish.mockImplementation(() => ({ on: (event, fn) => event === `up` && handlers.push(fn) }));
    const stop = advertise({ name: `Party`, port: 5000, enabled: true, host: `macrobeat.local` });
    vi.advanceTimersByTime(3000);
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ name: `Party 2`, host: `macrobeat-2.local` }));
    handlers[1]();
    vi.advanceTimersByTime(30000);
    expect(publish).toHaveBeenCalledTimes(2);
    stop();
    vi.useRealTimers();
  });
});

describe(`hostName`, () => {
  it(`adds .local once and keeps a valid label`, () => {
    expect(hostName(`macrobeat`)).toBe(`macrobeat.local`);
    expect(hostName(`Party.LOCAL`)).toBe(`party.local`);
    expect(hostName(`My Party!`)).toBe(`my-party.local`);
    expect(hostName(``)).toBe(`macrobeat.local`);
  });
});

describe(`friendlyUrl`, () => {
  it(`leaves the port off for 80`, () => {
    expect(friendlyUrl({ host: `macrobeat.local`, port: 80 })).toBe(`http://macrobeat.local/`);
    expect(friendlyUrl({ host: `macrobeat.local`, port: 5000 })).toBe(`http://macrobeat.local:5000/`);
  });
});
