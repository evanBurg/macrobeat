import fs from "node:fs";
import path from "node:path";
import { ROOT, DIST_DIR } from "./config.js";

const MANIFEST = [path.join(ROOT, `public`, `img`, `avatars`, `avatars.json`), path.join(DIST_DIR, `img`, `avatars`, `avatars.json`)];

// Read once at startup
const load = () => {
  const file = MANIFEST.find(candidate => fs.existsSync(candidate));
  return file ? JSON.parse(fs.readFileSync(file, `utf8`)) : { credits: [], avatars: [] };
};

export const manifest = load();

const byId = new Map(manifest.avatars.map(preset => [preset.id, preset]));

export const findPreset = id => (typeof id === `string` ? byId.get(id) : undefined);

export const randomPreset = (random = Math.random) => manifest.avatars[Math.floor(random() * manifest.avatars.length)];
