import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createLogging, formatFields, pruneLogs, redact, registerSecret } from "./logger.js";

const tmpDirs = [];
const tmpDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `macrobeat-logs-`));
  tmpDirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe(`redact`, () => {
  it(`masks HOST_SECRET and PLEX_TOKEN values from the environment`, () => {
    const env = { HOST_SECRET: `hunter22`, PLEX_TOKEN: `plexabc123` };
    expect(redact(`claim with hunter22 and plexabc123`, env)).toBe(`claim with [redacted] and [redacted]`);
  });

  it(`ignores empty or tiny env values`, () => {
    expect(redact(`a b c`, { HOST_SECRET: ``, PLEX_TOKEN: `a` })).toBe(`a b c`);
  });

  it(`masks secrets registered at runtime`, () => {
    registerSecret(`savedSecret99`);
    expect(redact(`got savedSecret99`, {})).toBe(`got [redacted]`);
  });

  it(`masks plex tokens in urls and headers`, () => {
    expect(redact(`GET /library/parts/1/2/file.mp3?X-Plex-Token=abc123&x=1`, {})).toBe(`GET /library/parts/1/2/file.mp3?X-Plex-Token=[redacted]&x=1`);
    expect(redact(`headers {"X-Plex-Token":"abc123"}`, {})).toBe(`headers {"X-Plex-Token":"[redacted]"}`);
  });

  it(`masks token and secret query params and fields`, () => {
    expect(redact(`GET /api/x?token=abc&secret=def&q=hi`, {})).toBe(`GET /api/x?token=[redacted]&secret=[redacted]&q=hi`);
    expect(redact(`GET /api/x?access_token=abc`, {})).toBe(`GET /api/x?access_token=[redacted]`);
    expect(redact(`claimed  token=abc by=Kev`, {})).toBe(`claimed  token=[redacted] by=Kev`);
  });

  it(`masks cookie headers and bearer tokens`, () => {
    expect(redact(`cookie: SID=abc; HSID=def`, {})).toBe(`cookie: [redacted]`);
    expect(redact(`Set-Cookie: a=b`, {})).toBe(`Set-Cookie: [redacted]`);
    expect(redact(`Authorization: Bearer xyz.abc`, {})).toBe(`Authorization: Bearer [redacted]`);
  });

  it(`masks the host link`, () => {
    expect(redact(`host link: http://192.168.1.2:5000/host/s3cr3t`, {})).toBe(`host link: http://192.168.1.2:5000/host/[redacted]`);
  });

  it(`leaves normal lines alone`, () => {
    expect(redact(`paused  by=Kev song="One More Time"`, {})).toBe(`paused  by=Kev song="One More Time"`);
  });
});

describe(`formatFields`, () => {
  it(`prints key=value, quoting values with spaces and skipping undefined`, () => {
    expect(formatFields({ by: `Kev`, song: `One More Time`, ms: 12, gone: undefined, ok: true })).toBe(`by=Kev song="One More Time" ms=12 ok=true`);
  });

  it(`prints errors as their message and objects as json`, () => {
    expect(formatFields({ err: new Error(`boom`), ids: [1, 2] })).toBe(`err=boom ids=[1,2]`);
  });
});

describe(`createLogging`, () => {
  const at = new Date(2026, 11, 17, 21, 4, 12, 345);

  it(`prints readable console lines at the chosen level`, () => {
    const lines = [];
    const { logger } = createLogging({ level: `info`, print: line => lines.push(line), now: () => at });
    const log = logger(`playback`);
    log.debug(`hidden`);
    log.info(`paused`, { by: `Kev` });
    log.warn(`stalled`);
    expect(lines).toEqual([`21:04:12 INFO  playback paused  by=Kev`, `21:04:12 WARN  playback stalled`]);
  });

  it(`adds colour only when asked`, () => {
    const lines = [];
    createLogging({ color: true, print: line => lines.push(line), now: () => at }).logger(`queue`).error(`oops`);
    expect(lines[0]).toContain(`\x1b[31mERROR`);
  });

  it(`redacts console lines`, () => {
    const lines = [];
    createLogging({ print: line => lines.push(line), now: () => at }).logger(`http`).info(`GET /x?token=abc`);
    expect(lines[0]).toContain(`token=[redacted]`);
  });

  it(`writes debug lines, iso times and error stacks to a daily file`, async () => {
    const dir = tmpDir();
    const lines = [];
    const logging = createLogging({ level: `info`, dir, print: line => lines.push(line), now: () => at });
    const log = logging.logger(`ytdlp`);
    log.debug(`resolving`, { url: `https://x.test/?token=abc` });
    log.error(`download failed`, { err: new Error(`boom`) });
    await logging.close();
    const text = fs.readFileSync(path.join(dir, `macrobeat-2026-12-17.log`), `utf8`);
    expect(text).toMatch(/^2026-12-17T21:04:12\.345[+-]\d\d:\d\d DEBUG ytdlp {4}resolving {2}url=https:\/\/x\.test\/\?token=\[redacted\]$/m);
    expect(text).toContain(`ERROR ytdlp    download failed  err=boom`);
    expect(text).toMatch(/\n {4}Error: boom\n {4}\s*at /);
    expect(lines).toEqual([`21:04:12 ERROR ytdlp    download failed  err=boom`]);
  });

  it(`starts a new file when the day changes`, async () => {
    const dir = tmpDir();
    let now = at;
    const logging = createLogging({ dir, print: () => {}, now: () => now });
    logging.logger(`server`).info(`one`);
    now = new Date(2026, 11, 18, 0, 0, 1);
    logging.logger(`server`).info(`two`);
    await logging.close();
    expect(fs.readdirSync(dir).sort()).toEqual([`macrobeat-2026-12-17.log`, `macrobeat-2026-12-18.log`]);
  });

  it(`warns once and keeps going when the folder can't be written`, () => {
    const dir = tmpDir();
    const blocked = path.join(dir, `file`);
    fs.writeFileSync(blocked, ``);
    const lines = [];
    const log = createLogging({ dir: path.join(blocked, `logs`), print: line => lines.push(line), now: () => at }).logger(`server`);
    log.info(`one`);
    log.info(`two`);
    expect(lines.filter(line => line.includes(`can't write log files`))).toHaveLength(1);
    expect(lines.filter(line => line.includes(`INFO`))).toHaveLength(2);
  });
});

describe(`pruneLogs`, () => {
  it(`deletes log files older than 7 days and keeps everything else`, () => {
    const dir = tmpDir();
    for (const name of [`macrobeat-2026-12-10.log`, `macrobeat-2026-12-11.log`, `macrobeat-2026-12-17.log`, `notes.txt`]) fs.writeFileSync(path.join(dir, name), ``);
    pruneLogs(dir, new Date(2026, 11, 17, 12));
    expect(fs.readdirSync(dir).sort()).toEqual([`macrobeat-2026-12-11.log`, `macrobeat-2026-12-17.log`, `notes.txt`]);
  });
});
