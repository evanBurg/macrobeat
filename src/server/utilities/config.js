import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), `..`, `..`, `..`);
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, `data`);
export const DIST_DIR = process.env.DIST_DIR ? path.resolve(process.env.DIST_DIR) : path.join(ROOT, `dist`);
export const PORT = parseInt(process.env.PORT, 10) || 5000;
export const QUERY_LIMIT = parseInt(process.env.QUERY_LIMIT, 10) || 15;
export const SEARCH_LIMIT = 30;
export const SEARCH_LIMIT_MAX = 50;
export const AUDIO_CACHE_MB = parseInt(process.env.AUDIO_CACHE_MB, 10) || 2048;
export const PREFETCH_COUNT = 2;
export const USER_AGENT = `Macrobeat/2.0`;
export const SEARCH_TTL = 24 * 3600;
export const LOOKUP_TTL = 30 * 24 * 3600;
export const MISS_TTL = 24 * 3600;
export const PUBLIC_URL = process.env.PUBLIC_URL?.trim() || ``;
export const PUBLIC_PORT = parseInt(process.env.PUBLIC_PORT, 10) || PORT;
export const LAN_ADDRESS = process.env.LAN_ADDRESS?.trim() || ``;
export const PARTY_NAME = process.env.PARTY_NAME?.trim() || `Macrobeat`;
export const MDNS_ENABLED = process.env.MDNS?.trim().toLowerCase() !== `off`;
export const MDNS_HOST = process.env.MDNS_HOST?.trim() || `macrobeat`;
export const AUTO_SPEAKER_TV = process.env.AUTO_SPEAKER_TV?.trim().toLowerCase() !== `off`;
export const HTTPS_DOMAIN = process.env.HTTPS_DOMAIN?.trim().toLowerCase() || ``;
export const HTTPS_PORT = parseInt(process.env.HTTPS_PORT, 10) || 443;
export const TLS_DIR = path.join(DATA_DIR, `tls`);
// People often paste just host:port from Plex's settings page
const withScheme = url => (url && !/^https?:\/\//i.test(url) ? `http://${url}` : url);
// Comma separated, tried in order, for a laptop that moves between the home network and elsewhere
export const PLEX_URLS = (process.env.PLEX_URL || ``)
  .split(`,`)
  .map(url => withScheme(url.trim()).replace(/\/+$/, ``))
  .filter(Boolean);
export const PLEX_URL = PLEX_URLS[0] || ``;
export const PLEX_TOKEN = process.env.PLEX_TOKEN?.trim() || ``;
export const LOG_LEVEL = process.env.LOG_LEVEL?.trim().toLowerCase() || `info`;
export const LOG_DIR = process.env.LOG_DIR ? path.resolve(process.env.LOG_DIR) : path.join(DATA_DIR, `logs`);
