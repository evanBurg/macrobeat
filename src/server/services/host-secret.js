import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "../utilities/index.js";
import { registerSecret } from "../utilities/logger.js";

const MIN_LENGTH = 3;
const GENERATED_LENGTH = 16;
const FILE_NAME = `host-secret.txt`;

const generate = () => crypto.randomBytes(GENERATED_LENGTH).toString(`base64url`).slice(0, GENERATED_LENGTH);

const readFile = file => {
  try {
    const value = fs.readFileSync(file, `utf8`).trim();
    return value.length >= MIN_LENGTH ? value : null;
  } catch {
    return null;
  }
};

// HOST_SECRET wins; otherwise the saved file; otherwise a new one is generated and saved
export const loadHostSecret = ({ dir = config.DATA_DIR, env = process.env } = {}) => {
  const fromEnv = env.HOST_SECRET?.trim();
  if (fromEnv && fromEnv.length >= MIN_LENGTH) return fromEnv;
  const file = path.join(dir, FILE_NAME);
  const saved = readFile(file);
  if (saved) return saved;
  const secret = generate();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, `${secret}\n`, { mode: 0o600 });
  return secret;
};

const sameSecret = (given, secret) => {
  const a = Buffer.from(String(given));
  const b = Buffer.from(secret);
  if (a.length !== b.length) {
    crypto.timingSafeEqual(b, b);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
};

export const createHostSecret = ({ secret = loadHostSecret(), getJoinUrl }) => {
  registerSecret(secret);
  const claimUrl = () => `${getJoinUrl().replace(/\/?$/, `/`)}host/${secret}`;
  const matches = given => typeof given === `string` && sameSecret(given, secret);
  return { claimUrl, matches };
};
