import { describe, it, expect, beforeEach, vi } from "vitest";
import { gainFor, parseLoudnorm, findFfmpeg, Loudness } from "./loudness.js";
import { AudioCache } from "../models/index.js";
import { db } from "../models/db.js";

const output = (input_i = `-9.52`) => `size=N/A time=00:00:10 speed=50x
[Parsed_loudnorm_0 @ 000001]
{
\t"input_i" : "${input_i}",
\t"input_tp" : "-0.10",
\t"input_lra" : "5.20",
\t"normalization_type" : "dynamic"
}
`;

describe(`gainFor`, () => {
  it(`turns masters louder than -10 LUFS down and leaves the rest alone`, () => {
    expect(gainFor(-20)).toBe(0);
    expect(gainFor(-10)).toBe(0);
    expect(gainFor(-7.52)).toBe(-2.5);
  });

  it(`never boosts and cuts at most 6 dB`, () => {
    expect(gainFor(-30)).toBe(0);
    expect(gainFor(0)).toBe(-6);
    expect(gainFor(10)).toBe(-6);
  });

  it(`is 0 when unknown`, () => {
    expect(gainFor(null)).toBe(0);
    expect(gainFor(undefined)).toBe(0);
    expect(gainFor(NaN)).toBe(0);
  });
});

describe(`parseLoudnorm`, () => {
  it(`reads the integrated loudness from ffmpeg's stderr`, () => {
    expect(parseLoudnorm(output())).toBe(-9.52);
    expect(parseLoudnorm(output(`-23.04`))).toBe(-23.04);
  });

  it(`returns null for silence, garbage and missing output`, () => {
    expect(parseLoudnorm(output(`-inf`))).toBeNull();
    expect(parseLoudnorm(`nothing here`)).toBeNull();
    expect(parseLoudnorm(`{ "input_i" : broken }`)).toBeNull();
    expect(parseLoudnorm(undefined)).toBeNull();
  });
});

describe(`findFfmpeg`, () => {
  it(`prefers FFMPEG_PATH, then PATH, else null`, async () => {
    const ok = new Set([`C:/ff.exe`, `ffmpeg`]);
    const runnable = async cmd => ok.has(cmd);
    expect(await findFfmpeg({ FFMPEG_PATH: `C:/ff.exe` }, runnable)).toBe(`C:/ff.exe`);
    expect(await findFfmpeg({ FFMPEG_PATH: `C:/bad.exe` }, runnable)).toBe(`ffmpeg`);
    expect(await findFfmpeg({}, runnable)).toBe(`ffmpeg`);
    expect(await findFfmpeg({}, async () => false)).toBeNull();
  });
});

describe(`Loudness`, () => {
  let on;
  let measure;
  const make = async found => {
    const loudness = new Loudness({ enabled: () => on, find: async () => found, measure });
    await loudness.ready;
    return loudness;
  };
  const settle = () => new Promise(resolve => setTimeout(resolve, 20));

  beforeEach(() => {
    db.exec(`DELETE FROM audio_cache`);
    AudioCache.put(`k1`, `/tmp/k1.m4a`, 10);
    AudioCache.put(`k2`, `/tmp/k2.m4a`, 10);
    on = true;
    measure = vi.fn(async (ffmpeg, file) => (file.includes(`k1`) ? -20 : -9));
    vi.spyOn(console, `log`).mockImplementation(() => {});
  });

  it(`measures one file at a time, stores the result and reports a gain`, async () => {
    const loudness = await make(`ffmpeg`);
    const seen = [];
    loudness.on(`measured`, event => seen.push(event));
    loudness.schedule(`k1`, `/tmp/k1.m4a`);
    loudness.schedule(`k1`, `/tmp/k1.m4a`);
    loudness.schedule(`k2`, `/tmp/k2.m4a`);
    await settle();
    expect(measure).toHaveBeenCalledTimes(2);
    expect(seen).toEqual([{ key: `k1`, lufs: -20 }, { key: `k2`, lufs: -9 }]);
    expect(AudioCache.getLoudness(`k1`)).toBe(-20);
    expect(loudness.gainFor(`k1`)).toBe(0);
    expect(loudness.gainFor(`k2`)).toBe(-1);
    loudness.schedule(`k1`, `/tmp/k1.m4a`);
    await settle();
    expect(measure).toHaveBeenCalledTimes(2);
  });

  it(`gives 0 gain while the setting is off or a file is unmeasured, and schedules nothing when off`, async () => {
    const loudness = await make(`ffmpeg`);
    expect(loudness.gainFor(`k1`)).toBe(0);
    on = false;
    loudness.schedule(`k1`, `/tmp/k1.m4a`);
    await settle();
    expect(measure).not.toHaveBeenCalled();
    AudioCache.setLoudness(`k1`, -20);
    expect(loudness.gainFor(`k1`)).toBe(0);
  });

  it(`is unavailable without ffmpeg`, async () => {
    const loudness = await make(null);
    expect(loudness.available()).toBe(false);
    loudness.schedule(`k1`, `/tmp/k1.m4a`);
    await settle();
    expect(measure).not.toHaveBeenCalled();
    AudioCache.setLoudness(`k1`, -20);
    expect(loudness.gainFor(`k1`)).toBe(0);
  });

  it(`keeps going after a failed measurement`, async () => {
    measure.mockRejectedValueOnce(new Error(`bad file`));
    const loudness = await make(`ffmpeg`);
    loudness.scheduleUnmeasured();
    await settle();
    expect(measure).toHaveBeenCalledTimes(2);
    expect(AudioCache.unmeasured()).toHaveLength(1);
  });
});
