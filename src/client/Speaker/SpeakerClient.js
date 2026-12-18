import { speakerGain, needsWebAudioVolume } from "./gain";
import { STALL_MS, isStuck, onUnexpectedPause } from "./recovery";

/**
 * Speaker side of the playback protocol. Owns an <audio> element and a socket.
 *
 * server -> speaker: speaker:load {url, queueId, positionMs, autoplay, gainDb}, speaker:pause,
 *                    speaker:resume, speaker:seek {positionMs}, speaker:volume {level},
 *                    speaker:gain {queueId, gainDb}
 * speaker -> server: speaker:register {name, kind}, speaker:position {positionMs, durationMs},
 *                    speaker:ended, speaker:error {message}, speaker:state {queueId, state}
 */
export class SpeakerClient {
  constructor({ socket, name = "Browser speaker", kind, onChange = () => {} }) {
    this.socket = socket;
    this.name = name;
    this.kind = kind;
    this.onChange = onChange;
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.queueId = null;
    this.blocked = false;
    this.started = false;
    this.timer = null;
    this.volume = 100;
    this.gainDb = 0;
    this.ctx = null;
    this.gain = null;
    this.url = null;
    this.onMeta = null;
    this.wanted = false;
    this.retries = 0;
    this.retryTimer = null;
    this.stallTimer = null;
    this.stalled = false;
  }

  // iOS Safari ignores audio.volume, so only there route through a GainNode.
  // Everywhere else the plain element is cleaner: Web Audio crackles and lags on TV hardware.
  setupGain() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx || this.ctx || !needsWebAudioVolume(navigator)) return;
    try {
      this.ctx = new Ctx();
      this.gain = this.ctx.createGain();
      this.ctx.createMediaElementSource(this.audio).connect(this.gain);
      this.gain.connect(this.ctx.destination);
    } catch (err) {
      this.ctx = null;
      this.gain = null;
    }
  }

  applyVolume(level) {
    this.volume = Math.max(0, Math.min(100, Number(level) || 0));
    const v = speakerGain(this.volume, this.gainDb);
    if (this.gain) {
      this.gain.gain.value = v;
      this.audio.volume = 1;
    } else {
      this.audio.volume = v;
    }
  }

  start() {
    if (this.started) return;
    this.started = true;
    const { socket, audio } = this;
    this.setupGain();
    this.applyVolume(this.volume);

    const register = () => socket.emit("speaker:register", { name: this.name, kind: this.kind });
    socket.on("connect", register);
    if (socket.connected) register();

    socket.on("speaker:load", ({ url, queueId, positionMs = 0, autoplay = true, gainDb = 0 }) => {
      this.queueId = queueId;
      this.gainDb = gainDb;
      this.applyVolume(this.volume);
      this.load(url, positionMs, autoplay);
    });
    socket.on("speaker:pause", () => {
      this.wanted = false;
      this.clearRecovery();
      audio.pause();
    });
    socket.on("speaker:resume", () => {
      this.wanted = true;
      this.play();
    });
    socket.on("speaker:seek", ({ positionMs }) => {
      audio.currentTime = positionMs / 1000;
    });
    socket.on("speaker:volume", ({ level }) => this.applyVolume(level));
    socket.on("speaker:gain", ({ queueId, gainDb = 0 }) => {
      if (queueId !== this.queueId) return;
      this.gainDb = gainDb;
      this.applyVolume(this.volume);
    });

    audio.addEventListener("pause", this.onPause);
    audio.addEventListener("waiting", this.watchStall);
    audio.addEventListener("stalled", this.watchStall);
    audio.addEventListener("playing", this.onPlaying);
    audio.addEventListener("ended", () => socket.emit("speaker:ended", { queueId: this.queueId }));
    audio.addEventListener("error", () =>
      socket.emit("speaker:error", { message: audio.error?.message || `media error ${audio.error?.code ?? ""}`.trim() })
    );

    this.timer = setInterval(() => {
      if (audio.paused || !this.queueId) return;
      socket.emit("speaker:position", {
        positionMs: Math.round(audio.currentTime * 1000),
        durationMs: Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : 0,
        queueId: this.queueId
      });
    }, 1000);

    this.onChange({ started: true });
  }

  // A second load before metadata arrives must not let the first one seek or autoplay
  load(url, positionMs, autoplay) {
    const { audio } = this;
    this.url = url;
    this.wanted = autoplay;
    this.clearRecovery();
    if (this.onMeta) audio.removeEventListener("loadedmetadata", this.onMeta);
    const onMeta = () => {
      if (this.onMeta === onMeta) this.onMeta = null;
      if (positionMs > 0) audio.currentTime = positionMs / 1000;
      if (autoplay) this.play();
    };
    this.onMeta = onMeta;
    audio.src = url;
    audio.addEventListener("loadedmetadata", onMeta, { once: true });
    audio.load();
  }

  // The OS or browser paused us (audio focus, a call, a headset) while the party wants music
  onPause = () => {
    const { audio } = this;
    if (this.retryTimer || this.onMeta) return;
    const decision = onUnexpectedPause({ wanted: this.wanted, ended: audio.ended, blocked: this.blocked, retries: this.retries });
    if (decision.action === "stalled") return this.reportStalled();
    if (decision.action !== "retry") return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.wanted || !audio.paused) return;
      this.retries += 1;
      // A failed play() fires no new pause event, so check again ourselves
      this.play().then(() => audio.paused && this.onPause());
    }, decision.delay);
  };

  watchStall = () => {
    const { audio } = this;
    if (!this.wanted || this.stallTimer) return;
    const startAt = audio.currentTime;
    this.stallTimer = setTimeout(() => {
      this.stallTimer = null;
      if (!isStuck({ wanted: this.wanted, paused: audio.paused, ended: audio.ended, startAt, nowAt: audio.currentTime })) return;
      this.reportStalled();
      if (this.url) this.load(this.url, Math.round(audio.currentTime * 1000), true);
    }, STALL_MS);
  };

  onPlaying = () => {
    this.retries = 0;
    clearTimeout(this.stallTimer);
    this.stallTimer = null;
    if (!this.stalled) return;
    this.stalled = false;
    this.socket.emit("speaker:state", { queueId: this.queueId, state: "playing" });
  };

  reportStalled() {
    if (this.stalled) return;
    this.stalled = true;
    this.socket.emit("speaker:state", { queueId: this.queueId, state: "stalled" });
  }

  clearRecovery() {
    clearTimeout(this.retryTimer);
    clearTimeout(this.stallTimer);
    this.retryTimer = null;
    this.stallTimer = null;
    this.retries = 0;
  }

  async play() {
    try {
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      await this.audio.play();
      this.setBlocked(false);
    } catch (err) {
      if (err.name === "NotAllowedError") this.setBlocked(true);
      else if (err.name !== "AbortError") this.socket.emit("speaker:error", { message: err.message });
    }
  }

  setBlocked(blocked) {
    if (this.blocked !== blocked) {
      this.blocked = blocked;
      this.onChange({ blocked });
    }
  }

  stop() {
    clearInterval(this.timer);
    this.wanted = false;
    this.clearRecovery();
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.started = false;
  }
}
