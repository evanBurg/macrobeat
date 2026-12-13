import { Bonjour } from "bonjour-service";
import { config, util } from "../utilities/index.js";

export const SERVICE_TYPE = `macrobeat`;

// "Macrobeat", "macrobeat.local" or "My Party!" all become a valid single-label .local name
export const hostName = (value = config.MDNS_HOST) => {
  const label = String(value ?? ``).trim().toLowerCase().replace(/\.local\.?$/, ``).replace(/[^a-z0-9]+/g, `-`).replace(/^-+|-+$/g, ``).slice(0, 63);
  return `${label || `macrobeat`}.local`;
};

export const friendlyUrl = ({ host = hostName(), port = config.PUBLIC_PORT } = {}) => `http://${host}${port === 80 ? `` : `:${port}`}/`;

// Advertises _macrobeat._tcp so the TV app can find the server, and answers for the friendly host name. Never throws.
export const advertise = ({ name = config.PARTY_NAME, port = config.PORT, version, enabled = config.MDNS_ENABLED, host = hostName() } = {}) => {
  if (!enabled) return () => {};
  try {
    const bonjour = new Bonjour(undefined, err => util.log(`mdns error: ${err.message}`));
    const service = bonjour.publish({ name, type: SERVICE_TYPE, protocol: `tcp`, port, host, txt: { path: `/tv`, version } });
    service.on?.(`error`, err => util.log(`mdns error: ${err.message}`));
    util.log(`mdns: advertising _${SERVICE_TYPE}._tcp "${name}" on port ${port}`);
    util.log(`mdns: friendly address ${friendlyUrl({ host, port })}`);
    return () => {
      try {
        bonjour.unpublishAll(() => bonjour.destroy());
      } catch (err) {
        util.log(`mdns stop failed: ${err.message}`);
      }
    };
  } catch (err) {
    util.log(`mdns unavailable: ${err.message}`);
    return () => {};
  }
};
