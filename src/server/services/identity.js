import { User } from "../models/index.js";
import { avatar, avatarPresets } from "../utilities/index.js";
import { HOST } from "./permissions.js";

export const NAME_MAX = 40;

// A name is enough; the avatar is a preset id or an upload and both are optional overrides.
// Returns { name, image, preset } or { error } with a message fit for a toast.
export const parseIdentify = (data = {}) => {
  const name = typeof data.username === `string` ? data.username.trim() : ``;
  if (!name) return { error: `Pick a name` };
  if (name.length > NAME_MAX) return { error: `Names can be at most ${NAME_MAX} characters` };
  const given = value => value !== undefined && value !== null && value !== ``;
  const hasIcon = given(data.icon);
  const hasPreset = given(data.avatarPreset);
  if (hasIcon && hasPreset) return { error: `Choose a preset avatar or upload a picture, not both` };
  const image = hasIcon ? avatar.decodeDataUrl(data.icon) : null;
  if (hasIcon && !image) return { error: `Profile picture must be a PNG, JPEG, WebP or GIF under 2 MB` };
  const preset = hasPreset ? avatarPresets.findPreset(data.avatarPreset) : null;
  if (hasPreset && !preset) return { error: `That avatar doesn't exist` };
  return { name, image, preset };
};

export const applyProfile = (id, { name, image, preset }) => {
  if (image) return User.updateProfile(id, name, image);
  if (preset) return User.updatePreset(id, name, preset.id);
  return User.updateName(id, name);
};

// A server with no host makes whoever finishes setting up next the host
export const electHost = user => {
  if (User.countHosts() > 0 || user.banned) return user;
  return User.setRole(user.unique_id, HOST);
};
