import * as spotifyservice from "./spotify-service.js";
import * as deezerservice from "./deezer-service.js";
import * as itunesservice from "./itunes-service.js";
import * as youtubemusicservice from "./youtube-music-service.js";
import * as youtubeservice from "./youtube-service.js";
import * as bandcampservice from "./bandcamp-service.js";
import * as soundcloudservice from "./soundcloud-service.js";
import { resolveToYouTube, rematchToYouTube } from "./track-matcher.js";
import { lookupTrackFields } from "./metadata-lookup.js";
import { enrichSong } from "./library-enrichment.js";
import { QueueEngine } from "./queue-engine.js";
import { Playback } from "./playback.js";
import { HistoryRecorder } from "./play-history.js";
import { AudioCache } from "./audio-cache.js";
import { ensureYtdlp, updateYtdlpInBackground, fetchInfo } from "./ytdlp.js";

export {
  youtubeservice,
  deezerservice,
  itunesservice,
  youtubemusicservice,
  soundcloudservice,
  bandcampservice,
  spotifyservice,
  resolveToYouTube,
  rematchToYouTube,
  lookupTrackFields,
  enrichSong,
  QueueEngine,
  Playback,
  HistoryRecorder,
  AudioCache,
  ensureYtdlp,
  updateYtdlpInBackground,
  fetchInfo
};
export * as permissions from "./permissions.js";
export * as identity from "./identity.js";
export * as lanAddress from "./lan-address.js";
export * as social from "./social.js";
export * as chat from "./chat.js";
export * as playlists from "./playlists.js";
export { createParty } from "./party.js";
export { createHostSecret } from "./host-secret.js";
export { createHostClaim } from "./host-claim.js";
export { advertise as advertiseMdns } from "./mdns.js";
