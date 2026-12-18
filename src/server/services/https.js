import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { X509Certificate } from "node:crypto";
import { config } from "../utilities/index.js";
import { logger } from "../utilities/logger.js";

const log = logger(`server`);

const DAY_MS = 24 * 3600 * 1000;
const WARN_DAYS = 14;

export const certFiles = (dir = config.TLS_DIR) => ({
  cert: path.join(dir, `cert.pem`),
  key: path.join(dir, `key.pem`),
  account: path.join(dir, `account.pem`)
});

export const readCert = (dir = config.TLS_DIR) => {
  const files = certFiles(dir);
  if (!fs.existsSync(files.cert) || !fs.existsSync(files.key)) return null;
  const cert = fs.readFileSync(files.cert);
  const x509 = new X509Certificate(cert);
  return { cert, key: fs.readFileSync(files.key), expires: new Date(x509.validTo), x509 };
};

export const daysLeft = (expires, now = Date.now()) => Math.floor((expires.getTime() - now) / DAY_MS);

export const expiryWarning = (expires, now = Date.now()) => {
  const days = daysLeft(expires, now);
  if (days < 0) return `https: the certificate has expired. Run pnpm cert to renew it`;
  if (days <= WARN_DAYS) return `https: the certificate expires in ${days} ${days === 1 ? `day` : `days`}. Run pnpm cert to renew it`;
  return null;
};

const local = new BlockList();
local.addSubnet(`10.0.0.0`, 8);
local.addSubnet(`172.16.0.0`, 12);
local.addSubnet(`192.168.0.0`, 16);
local.addSubnet(`127.0.0.0`, 8);
local.addSubnet(`169.254.0.0`, 16);
local.addSubnet(`fc00::`, 7, `ipv6`);
local.addSubnet(`fe80::`, 10, `ipv6`);
local.addAddress(`::1`, `ipv6`);

// HTTPS is for the home network only, even if a port forward ever exposes it
export const isLocalAddress = address => {
  const plain = String(address ?? ``).replace(/^::ffff:/i, ``);
  const family = isIP(plain);
  if (!family) return false;
  return local.check(plain, family === 6 ? `ipv6` : `ipv4`);
};

export const httpsUrl = (domain = config.HTTPS_DOMAIN, port = config.HTTPS_PORT) => `https://${domain}${port === 443 ? `` : `:${port}`}/`;

// Serves the app over HTTPS next to plain HTTP when HTTPS_DOMAIN is set and a certificate exists. Never throws.
export const startHttps = ({ app, io, domain = config.HTTPS_DOMAIN, port = config.HTTPS_PORT, dir = config.TLS_DIR } = {}) => {
  if (!domain) return () => {};
  let current;
  try {
    current = readCert(dir);
  } catch (err) {
    log.warn(`https: couldn't read the certificate`, { err });
    return () => {};
  }
  if (!current) {
    log.warn(`https: no certificate yet for ${domain}. Run pnpm cert to get one`);
    return () => {};
  }
  if (!current.x509.checkHost(domain)) log.warn(`https: the certificate isn't for ${domain}. Run pnpm cert to get a new one`);

  const server = https.createServer({ cert: current.cert, key: current.key }, app);
  server.on(`connection`, socket => {
    if (!isLocalAddress(socket.remoteAddress)) socket.destroy();
  });
  server.on(`error`, err => log.warn(`https unavailable`, { port, err }));
  io.attach(server);
  server.listen(port, () => log.info(`https: serving ${httpsUrl(domain, port)}`, { daysLeft: daysLeft(current.expires) }));

  // Picks up a renewed certificate without a restart, and nags while it's close to expiring
  const check = () => {
    try {
      const next = readCert(dir);
      if (next && !next.cert.equals(current.cert)) {
        server.setSecureContext({ cert: next.cert, key: next.key });
        current = next;
        log.info(`https: loaded the renewed certificate`);
      }
    } catch (err) {
      log.warn(`https: couldn't reload the certificate`, { err });
    }
    const warning = expiryWarning(current.expires);
    if (warning) log.warn(warning);
  };
  check();
  const timer = setInterval(check, 12 * 3600 * 1000);
  timer.unref();
  return () => {
    clearInterval(timer);
    server.close();
  };
};
