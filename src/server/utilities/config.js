import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), `..`, `..`, `..`);
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, `data`);
export const DIST_DIR = path.join(ROOT, `dist`);
export const PORT = parseInt(process.env.PORT, 10) || 5000;
export const QUERY_LIMIT = parseInt(process.env.QUERY_LIMIT, 10) || 15;
export const AUDIO_CACHE_MB = parseInt(process.env.AUDIO_CACHE_MB, 10) || 2048;
export const PREFETCH_COUNT = 2;
export const USER_AGENT = `Macrobeat/2.0`;
export const SEARCH_TTL = 24 * 3600;
export const LOOKUP_TTL = 30 * 24 * 3600;
export const MISS_TTL = 24 * 3600;
export const PUBLIC_URL = process.env.PUBLIC_URL?.trim() || ``;
export const PUBLIC_PORT = parseInt(process.env.PUBLIC_PORT, 10) || PORT;
export const PARTY_NAME = process.env.PARTY_NAME?.trim() || `Macrobeat`;
export const MDNS_ENABLED = process.env.MDNS?.trim().toLowerCase() !== `off`;
export const AUTO_SPEAKER_TV = process.env.AUTO_SPEAKER_TV?.trim().toLowerCase() !== `off`;
