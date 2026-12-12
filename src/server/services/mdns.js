import { Bonjour } from "bonjour-service";
import { config, util } from "../utilities/index.js";

export const SERVICE_TYPE = `macrobeat`;

// Advertises _macrobeat._tcp so the TV app can find the server. Never throws.
export const advertise = ({ name = config.PARTY_NAME, port = config.PORT, version, enabled = config.MDNS_ENABLED } = {}) => {
  if (!enabled) return () => {};
  try {
    const bonjour = new Bonjour(undefined, err => util.log(`mdns error: ${err.message}`));
    const service = bonjour.publish({ name, type: SERVICE_TYPE, protocol: `tcp`, port, txt: { path: `/tv`, version } });
    service.on?.(`error`, err => util.log(`mdns error: ${err.message}`));
    util.log(`mdns: advertising _${SERVICE_TYPE}._tcp "${name}" on port ${port}`);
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
