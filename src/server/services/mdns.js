import { Bonjour } from "bonjour-service";
import { config } from "../utilities/index.js";
import { logger } from "../utilities/logger.js";

const log = logger(`server`);

export const SERVICE_TYPE = `macrobeat`;

// "Macrobeat", "macrobeat.local" or "My Party!" all become a valid single-label .local name
export const hostName = (value = config.MDNS_HOST) => {
  const label = String(value ?? ``).trim().toLowerCase().replace(/\.local\.?$/, ``).replace(/[^a-z0-9]+/g, `-`).replace(/^-+|-+$/g, ``).slice(0, 63);
  return `${label || `macrobeat`}.local`;
};

export const friendlyUrl = ({ host = hostName(), port = config.PUBLIC_PORT } = {}) => `http://${host}${port === 80 ? `` : `:${port}`}/`;

const PROBE_MS = 3000;
const MAX_NAMES = 5;

// Advertises _macrobeat._tcp so the TV app can find the server, and answers for the friendly host name. Never throws.
export const advertise = ({ name = config.PARTY_NAME, port = config.PORT, version, enabled = config.MDNS_ENABLED, host = hostName() } = {}) => {
  if (!enabled) return () => {};
  try {
    const bonjour = new Bonjour(undefined, err => log.warn(`mdns error`, { err }));
    let timer;
    // The library gives up without telling anyone when another server has the name, so take the next free one
    const publish = attempt => {
      const suffix = attempt > 1 ? attempt : ``;
      const as = suffix ? `${name} ${suffix}` : name;
      const at = suffix ? host.replace(/\.local$/, `-${suffix}.local`) : host;
      const service = bonjour.publish({ name: as, type: SERVICE_TYPE, protocol: `tcp`, port, host: at, txt: { path: `/tv`, version } });
      service.on?.(`error`, err => log.warn(`mdns error`, { err }));
      service.on?.(`up`, () => {
        clearTimeout(timer);
        log.info(`mdns advertising`, { service: `_${SERVICE_TYPE}._tcp`, name: as, port });
        log.info(`friendly address ${friendlyUrl({ host: at, port })}`);
      });
      timer = setTimeout(() => {
        log.warn(`another Macrobeat on this network is already called ${as}`);
        if (attempt < MAX_NAMES) publish(attempt + 1);
      }, PROBE_MS);
      timer.unref?.();
    };
    publish(1);
    return () => {
      clearTimeout(timer);
      try {
        bonjour.unpublishAll(() => bonjour.destroy());
      } catch (err) {
        log.warn(`mdns stop failed`, { err });
      }
    };
  } catch (err) {
    log.warn(`mdns unavailable`, { err });
    return () => {};
  }
};
