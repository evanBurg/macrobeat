import { PartySettings } from "../models/index.js";

const toggle = value => ({ type: `boolean`, default: value });
const amount = (value, min, max, step) => ({ type: `number`, default: value, min, max, step });

export const SCHEMA = {
  fairQueue: toggle(false),
  voteSkip: toggle(true),
  voteSkipPercent: amount(50, 10, 100, 5),
  voteSkipMin: amount(2, 1, 20, 1),
  playNextLimit: toggle(false),
  playNextLimitCount: amount(2, 1, 10, 1),
  playNextLimitMinutes: amount(30, 5, 120, 5),
  lyrics: toggle(false),
  autoplaySimilar: toggle(false),
  normalizeVolume: toggle(true),
  blockDuplicates: toggle(true),
  showJoinUrl: toggle(false),
  chatOnTv: toggle(true),
  guestsCanPause: toggle(false)
};

export const KEYS = Object.keys(SCHEMA);

const isValid = (rule, value) => {
  if (rule.type === `boolean`) return typeof value === `boolean`;
  return Number.isInteger(value) && value >= rule.min && value <= rule.max && (value - rule.min) % rule.step === 0;
};

export const all = () => {
  const stored = PartySettings.getAll();
  return Object.fromEntries(KEYS.map(key => [key, isValid(SCHEMA[key], stored[key]) ? stored[key] : SCHEMA[key].default]));
};

export const get = key => all()[key];

// `data` is the raw socket payload `{ key, value }`
export const validate = data => {
  const { key, value } = data && typeof data === `object` ? data : {};
  if (!Object.hasOwn(SCHEMA, key)) return { ok: false, message: `Unknown setting` };
  const rule = SCHEMA[key];
  if (isValid(rule, value)) return { ok: true, key, value };
  const message =
    rule.type === `boolean` ? `${key} must be on or off` : `${key} must be a whole number from ${rule.min} to ${rule.max} in steps of ${rule.step}`;
  return { ok: false, message };
};

export const update = data => {
  const verdict = validate(data);
  if (!verdict.ok) return verdict;
  PartySettings.set(verdict.key, verdict.value);
  return { ok: true, key: verdict.key, value: verdict.value, settings: all() };
};
