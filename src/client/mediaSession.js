import { createSilentAudioUrl } from "./silence";

export const ARTWORK_SIZES = [96, 128, 192, 256, 384, 512];
const IMAGE_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", avif: "image/avif", svg: "image/svg+xml" };
const SEEKS = ["seekto", "seekforward", "seekbackward"];
const SEEK_STEP = 10;
const DRIFT_S = 1.5;

export const imageType = src => {
  try {
    const ext = (new URL(src).pathname.match(/\.([a-z0-9]+)$/i) || [])[1];
    return (ext && IMAGE_TYPES[ext.toLowerCase()]) || null;
  } catch {
    return null;
  }
};

// One art URL listed at every size, so each OS picks without guessing
export const artworkFor = (image, base) => {
  if (!image) return [];
  let src;
  try {
    src = new URL(image, base).href;
  } catch {
    return [];
  }
  const type = imageType(src);
  return ARTWORK_SIZES.map(size => ({ src, sizes: `${size}x${size}`, ...(type ? { type } : {}) }));
};

export const metadataFor = (song, base) =>
  song ? { title: song.Name || "", artist: song.Artist || "", album: song.Album || "", artwork: artworkFor(song.Image, base) } : null;

export const metadataKey = meta => (meta ? JSON.stringify([meta.title, meta.artist, meta.album, meta.artwork.length ? meta.artwork[0].src : ""]) : "");

// The server's snapshot plus the time since it arrived
export const positionFor = ({ positionMs, receivedAt, ticking, duration, now }) => {
  const seconds = ((positionMs || 0) + (ticking ? now - receivedAt : 0)) / 1000;
  return Math.max(0, duration > 0 ? Math.min(seconds, duration) : seconds);
};

// Whether the OS's own guess at the position has fallen out of step with the party
export const positionChanged = (prev, next, now) => {
  if (!prev) return true;
  if (prev.duration !== next.duration || prev.playing !== next.playing) return true;
  const expected = prev.position + (prev.playing ? (now - prev.at) / 1000 : 0);
  return Math.abs(expected - next.position) > DRIFT_S;
};

export const seekTarget = (action, details, now, duration) => {
  const step = (details && details.seekOffset) || SEEK_STEP;
  const target = action === "seekto" ? details.seekTime : action === "seekforward" ? now + step : now - step;
  return Math.max(0, Math.min(duration, target));
};

const setHandler = (action, handler) => {
  try {
    navigator.mediaSession.setActionHandler(action, handler);
  } catch {
    // Older browsers throw on actions they don't know
  }
};

// Looping silence makes the browser treat the page as playing, so the OS shows its media controls.
// `read` returns { song, playing, ticking, positionMs, receivedAt, duration, isHost, canPause }; `act` sends play, pause, next, prev or seek.
export class MediaSession {
  constructor({ read, act }) {
    this.read = read;
    this.act = act;
    this.audio = null;
    this.metaKey = null;
    this.position = null;
    this.seeking = null;
    this.unlocking = false;
  }

  get active() {
    return !!this.audio;
  }

  setUp() {
    if (this.audio) return;
    const audio = document.createElement("audio");
    audio.src = createSilentAudioUrl();
    audio.loop = true;
    document.body.appendChild(audio);
    this.audio = audio;
    // Playing inside the gesture unlocks the element so it can start later without one (iOS); sync leaves it alone until then
    this.unlocking = true;
    audio.play().catch(() => {}).finally(() => {
      this.unlocking = false;
      this.sync();
    });
    setHandler("play", () => this.playPause(true));
    setHandler("pause", () => this.playPause(false));
    setHandler("previoustrack", () => this.read().isHost && this.act("prev"));
    setHandler("nexttrack", () => this.read().isHost && this.act("next"));
    this.sync();
  }

  tearDown() {
    if (!this.audio) return;
    this.audio.pause();
    URL.revokeObjectURL(this.audio.src);
    this.audio.remove();
    this.audio = null;
    ["play", "pause", "previoustrack", "nexttrack"].forEach(action => setHandler(action, null));
    this.setSeekHandlers(false);
    const session = navigator.mediaSession;
    session.metadata = null;
    session.playbackState = "none";
    this.metaKey = null;
    this.position = null;
  }

  playPause(wantPlay) {
    const state = this.read();
    if (state.canPause && wantPlay !== state.playing) this.act(wantPlay ? "play" : "pause");
    // A refused press still flips the OS button, so put it back
    else this.sync(true);
  }

  setSeekHandlers(on) {
    if (this.seeking === on) return;
    this.seeking = on;
    SEEKS.forEach(action => setHandler(action, on ? details => this.seek(action, details) : null));
  }

  seek(action, details) {
    const state = this.read();
    if (!state.isHost || !(state.duration > 0)) return;
    this.act("seek", seekTarget(action, details, positionFor({ ...state, now: performance.now() }), state.duration));
  }

  sync(force = false) {
    if (!this.audio) return;
    const state = this.read();
    const session = navigator.mediaSession;
    // The OS shows paused only when the page's own audio is paused too
    if (!this.unlocking && state.playing) this.audio.play().catch(() => {});
    else if (!this.unlocking) this.audio.pause();
    this.setSeekHandlers(!!state.isHost);

    const meta = metadataFor(state.song, window.location.href);
    const key = metadataKey(meta);
    if (force || key !== this.metaKey) {
      this.metaKey = key;
      try {
        session.metadata = meta ? new MediaMetadata(meta) : null;
      } catch {
        session.metadata = null;
      }
    }
    session.playbackState = state.playing ? "playing" : "paused";

    if (!session.setPositionState || !(state.duration > 0)) return;
    const now = performance.now();
    const next = { duration: state.duration, playing: !!state.playing, position: positionFor({ ...state, now }), at: now };
    if (!force && !positionChanged(this.position, next, now)) return;
    this.position = next;
    try {
      session.setPositionState({ duration: next.duration, position: next.position, playbackRate: 1 });
    } catch {
      // Older browsers reject some position states
    }
  }
}
