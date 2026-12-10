import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AudioCache } from "./audio-cache.js";

let dir;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), `macrobeat-cache-`));
  vi.spyOn(console, `log`).mockImplementation(() => {});
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

const fakeDownload = failing =>
  vi.fn(async (url, to, key) => {
    if (failing.some(bad => url.includes(bad))) throw new Error(`Requested format is not available`);
    const file = path.join(to, `${key}.m4a`);
    fs.writeFileSync(file, `audio`);
    return file;
  });

const track = { ID: `dz1`, Type: `deezer`, Name: `Midnight City`, Artist: `M83`, Length: 244 };

describe(`audio cache retries`, () => {
  it(`asks the resolver for another source when a download fails`, async () => {
    const download = fakeDownload([`bad`]);
    const cache = new AudioCache({ dir, download });
    const retry = vi.fn(async () => `https://www.youtube.com/watch?v=good`);
    cache.registerResolver(`deezer`, async () => `https://www.youtube.com/watch?v=bad`, retry);

    const { path: file } = await cache.ensure(track);

    expect(retry).toHaveBeenCalledWith(track, `https://www.youtube.com/watch?v=bad`);
    expect(download).toHaveBeenCalledTimes(2);
    expect(fs.existsSync(file)).toBe(true);
  });

  it(`gives up with the original error when there is no other source`, async () => {
    const cache = new AudioCache({ dir, download: fakeDownload([`bad`]) });
    cache.registerResolver(`deezer`, async () => `https://www.youtube.com/watch?v=bad`, async () => null);
    await expect(cache.ensure(track)).rejects.toThrow(`Requested format`);
  });

  it(`does not retry sources without a retry hook`, async () => {
    const download = fakeDownload([`bad`]);
    const cache = new AudioCache({ dir, download });
    cache.registerResolver(`deezer`, async () => `https://www.youtube.com/watch?v=bad`);
    await expect(cache.ensure(track)).rejects.toThrow(`Requested format`);
    expect(download).toHaveBeenCalledTimes(1);
  });
});
