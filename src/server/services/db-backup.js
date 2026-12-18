import fs from "node:fs";
import path from "node:path";
import { localDay } from "../utilities/logger.js";

const FILE_NAME = /^macrobeat-(\d{4}-\d{2}-\d{2})\.db$/;
const DAY_MS = 24 * 60 * 60 * 1000;
export const KEEP = 7;

// Newest first; anything past the last KEEP days is deleted
export const staleBackups = (names, keep = KEEP) =>
  names
    .filter(name => FILE_NAME.test(name))
    .sort()
    .reverse()
    .slice(keep);

/**
 * One copy of the database a day in <dir>, keeping the last week. A day that already has a copy is skipped,
 * so restarts don't pile them up.
 */
export const createDbBackup = ({ db, dir, now = () => new Date(), log = null, keep = KEEP }) => {
  const run = () => {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `macrobeat-${localDay(now())}.db`);
      if (!fs.existsSync(file)) {
        db.exec(`VACUUM INTO '${file.replace(/'/g, `''`)}'`);
        log?.info(`backed up the database`, { file: path.basename(file) });
      }
      staleBackups(fs.readdirSync(dir), keep).forEach(name => fs.rmSync(path.join(dir, name), { force: true }));
    } catch (err) {
      log?.warn(`couldn't back up the database`, { error: err.message });
    }
  };
  return {
    run,
    start: () => {
      run();
      const timer = setInterval(run, DAY_MS / 4);
      timer.unref?.();
      return () => clearInterval(timer);
    }
  };
};
