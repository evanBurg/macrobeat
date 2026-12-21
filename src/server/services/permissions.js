export const HOST = `host`;
export const USER = `user`;
export const ROLES = [HOST, USER];

const OPEN = `open`;
const MEMBER = `member`;
const HOST_ONLY = `host`;

// Every socket event a guest can send. `action` completes "Only hosts can ..."
export const RULES = {
  init: { access: OPEN },
  identify: { access: OPEN },
  getupdate: { access: OPEN },
  "library:get": { access: OPEN },
  // Lets a resumed page check that its socket is really alive
  "ping:check": { access: OPEN },
  // Speakers are devices (a PC page or the TV app) with no profile
  "speaker:register": { access: OPEN },
  "speaker:position": { access: OPEN },
  "speaker:ended": { access: OPEN },
  "speaker:error": { access: OPEN },
  "speaker:state": { access: OPEN },
  // Only the active TV speaker may send it; the handler checks that
  "speaker:control": { access: OPEN },
  // A brand new device has no profile yet and may be redeeming a code to get one
  "link:redeem": { access: OPEN },

  queue: { access: MEMBER },
  queueMultiple: { access: MEMBER },
  playNext: { access: MEMBER },
  playNextMultiple: { access: MEMBER },
  removeFromQueue: { access: MEMBER, action: `remove songs others added`, ownership: true },
  removeFromQueueMultiple: { access: MEMBER, action: `remove songs others added`, ownership: true },
  reorder: { access: MEMBER, action: `reorder songs others added`, ownership: true },
  queueUrl: { access: MEMBER },
  "skip:vote": { access: MEMBER },
  react: { access: MEMBER },
  // Guests may only when the host allows it; the handler checks canPause
  play: { access: MEMBER },
  pause: { access: MEMBER },
  playpause: { access: MEMBER },
  addToLibrary: { access: MEMBER },
  addToLibraryMultiple: { access: MEMBER },
  removeFromLibrary: { access: MEMBER },
  removeArtistFromLibrary: { access: MEMBER },
  removeAlbumFromLibrary: { access: MEMBER },
  setArtistImage: { access: MEMBER },
  setAlbumImage: { access: MEMBER },

  "status:set": { access: MEMBER },
  "status:clear": { access: MEMBER, action: `clear other people's statuses`, ownership: true },
  "chat:send": { access: MEMBER },
  "chat:delete": { access: MEMBER, action: `delete other people's messages`, ownership: true },
  "chat:read": { access: MEMBER },
  poke: { access: MEMBER },
  "host:claim": { access: MEMBER },
  "link:create": { access: MEMBER },
  "playlist:create": { access: MEMBER },
  "playlist:addTracks": { access: MEMBER },
  "playlist:queue": { access: MEMBER },
  "playlist:saveDay": { access: MEMBER },
  "playlist:rename": { access: MEMBER, action: `rename playlists others made`, ownership: true },
  "playlist:delete": { access: MEMBER, action: `delete playlists others made`, ownership: true },
  "playlist:removeTrack": { access: MEMBER, action: `edit playlists others made`, ownership: true },
  "playlist:removeTracks": { access: MEMBER, action: `edit playlists others made`, ownership: true },
  "playlist:reorder": { access: MEMBER, action: `edit playlists others made`, ownership: true },

  repeat: { access: HOST_ONLY, action: `change repeat` },
  shuffle: { access: HOST_ONLY, action: `shuffle the queue` },
  nextTrack: { access: HOST_ONLY, action: `skip tracks` },
  prevTrack: { access: HOST_ONLY, action: `skip tracks` },
  jumpTo: { access: HOST_ONLY, action: `jump to a song` },
  scrub: { access: HOST_ONLY, action: `seek` },
  volume: { access: HOST_ONLY, action: `change the volume` },
  clearQueue: { access: HOST_ONLY, action: `clear the queue` },
  kickuser: { access: HOST_ONLY, action: `kick people` },
  "user:unban": { access: HOST_ONLY, action: `unban people` },
  "user:remove": { access: HOST_ONLY, action: `remove people` },
  "user:merge": { access: HOST_ONLY, action: `merge people` },
  "user:setRole": { access: HOST_ONLY, action: `change roles` },
  "speaker:select": { access: HOST_ONLY, action: `choose the speaker` },
  "settings:update": { access: HOST_ONLY, action: `change party settings` }
};

export const isHost = user => !!user && user.account_type === HOST && !user.banned;

export const isIdentified = user => !!user && typeof user.user_name === `string` && user.user_name.trim() !== ``;

const deny = message => ({ ok: false, message });

// `user` is the database row for the socket's user, or null/undefined
export const authorize = (event, user) => {
  const rule = RULES[event];
  if (!rule) return deny(`Unknown action`);
  if (rule.access === OPEN) return { ok: true };
  if (!isIdentified(user)) return deny(`Set up your profile first`);
  if (rule.access === HOST_ONLY && !isHost(user)) return deny(`Only hosts can ${rule.action}`);
  return { ok: true };
};

const addedByUser = (user, item) => !!item.addedBy && item.addedBy === user.unique_id;

export const canRemove = (user, item) =>
  isHost(user) || addedByUser(user, item) ? { ok: true } : deny(`Only hosts can ${RULES.removeFromQueue.action}`);

// Splits queue items into the ones this user may remove and a count of the rest
export const splitRemovable = (user, items) => {
  const allowed = items.filter(item => canRemove(user, item).ok);
  return { allowed, denied: items.length - allowed.length };
};

// `before` and `after` are queue items. A guest may only move their own songs, so everyone
// else's songs must keep their relative order.
export const canReorder = (user, before, after) => {
  if (isHost(user)) return { ok: true };
  const others = items => items.filter(item => !addedByUser(user, item)).map(item => item.queueId);
  const a = others(before);
  const b = others(after);
  const unchanged = a.length === b.length && a.every((id, i) => id === b[i]);
  return unchanged ? { ok: true } : deny(`Only hosts can ${RULES.reorder.action}`);
};

// Phones can send pause on their own (a call, headphones unplugged), so guests only get it when the host turns it on
export const canPause = (user, guestsCanPause) =>
  isHost(user) || guestsCanPause === true ? { ok: true } : deny(`Only the host can pause right now`);

// The creator or a host may change a playlist; anyone may add to one
export const canEditPlaylist = (user, playlist) =>
  isHost(user) || playlist.created_by === user.unique_id ? { ok: true } : deny(`Only the creator or a host can change this playlist`);

// A role change must leave at least one host
export const canSetRole = (target, role, hostCount) => {
  if (!ROLES.includes(role)) return deny(`Unknown role`);
  if (!isIdentified(target)) return deny(`That person hasn't joined yet`);
  if (target.account_type === HOST && role !== HOST && hostCount <= 1) return deny(`There must always be at least one host`);
  return { ok: true };
};

// A ban would carry over to the profile that stays, so banned people are left out
export const canMerge = (from, into) => {
  if (!isIdentified(from) || !isIdentified(into)) return deny(`Couldn't find that person`);
  if (from.unique_id === into.unique_id) return deny(`Pick two different people`);
  if (from.banned || into.banned) return deny(`Unban them first`);
  return { ok: true };
};
