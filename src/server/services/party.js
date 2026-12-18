import QRCode from "qrcode";
import { config } from "../utilities/index.js";
import { logger } from "../utilities/logger.js";
import * as plexservice from "./plex-service.js";
import { pickLanAddress, buildJoinUrl } from "./lan-address.js";

const log = logger(`party`);

const CHECK_MS = 60 * 1000;

// Dark modules on a white background; the client frames it as a rounded white card
const qrSvg = url => QRCode.toString(url, { type: `svg`, margin: 1, errorCorrectionLevel: `M`, color: { dark: `#000000ff`, light: `#ffffffff` } });

export const createParty = ({
  getAddress = () => pickLanAddress(),
  publicUrl = config.PUBLIC_URL,
  port = config.PUBLIC_PORT,
  name = config.PARTY_NAME,
  friendlyUrl = null,
  plex = plexservice.enabled()
} = {}) => {
  let cached = null;
  let cachedFor = null;

  const joinUrl = () => buildJoinUrl({ publicUrl, address: getAddress(), port });

  const info = async () => {
    const url = joinUrl();
    if (cachedFor !== url) {
      cached = { joinUrl: url, qrSvg: await qrSvg(url), hostPin: null, name, friendlyUrl, plex };
      cachedFor = url;
    }
    return cached;
  };

  // Calls onChange when the join address changes; returns a stop function
  const watch = (onChange, every = CHECK_MS) => {
    let last = joinUrl();
    const timer = setInterval(() => {
      const next = joinUrl();
      if (next === last) return;
      log.info(`join address changed`, { from: last, to: next });
      last = next;
      onChange(next);
    }, every);
    timer.unref?.();
    return () => clearInterval(timer);
  };

  return { info, watch, joinUrl };
};
