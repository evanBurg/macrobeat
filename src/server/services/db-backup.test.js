import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { createDbBackup, staleBackups } from "./db-backup.js";

const dirs = [];
const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `mb-backup-`));
  dirs.push(dir);
  return dir;
};
afterEach(() => dirs.splice(0).forEach(dir => fs.rmSync(dir, { recursive: true, force: true })));

describe(`staleBackups`, () => {
  it(`keeps the newest days and ignores other files`, () => {
    const names = [`macrobeat-2026-12-01.db`, `macrobeat-2026-12-03.db`, `notes.txt`, `macrobeat-2026-12-02.db`];
    expect(staleBackups(names, 2)).toEqual([`macrobeat-2026-12-01.db`]);
  });
});

describe(`createDbBackup`, () => {
  it(`writes one readable copy a day and prunes old ones`, () => {
    const dir = tempDir();
    const db = new DatabaseSync(path.join(tempDir(), `live.db`));
    db.exec(`CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('hi')`);
    let day = new Date(2026, 11, 1, 12);
    const backup = createDbBackup({ db, dir, now: () => day, keep: 2 });
    backup.run();
    backup.run();
    expect(fs.readdirSync(dir)).toEqual([`macrobeat-2026-12-01.db`]);
    const copy = new DatabaseSync(path.join(dir, `macrobeat-2026-12-01.db`), { readOnly: true });
    expect(copy.prepare(`SELECT v FROM t`).get().v).toBe(`hi`);
    copy.close();
    for (const d of [2, 3]) {
      day = new Date(2026, 11, d, 12);
      backup.run();
    }
    expect(fs.readdirSync(dir).sort()).toEqual([`macrobeat-2026-12-02.db`, `macrobeat-2026-12-03.db`]);
  });
});
