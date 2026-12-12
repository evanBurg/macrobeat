import { speakerGain, needsWebAudioVolume } from "./gain";

/**
 * Speaker side of the playback protocol. Owns an <audio> element and a socket.
 *
 * server -> speaker: speaker:load {url, queueId, positionMs, autoplay, gainDb}, speaker:pause,
 *                    speaker:resume, speaker:seek {positionMs}, speaker:volume {level},
 *                    speaker:gain {queueId, gainDb}
 * speaker -> server: speaker:register {name, kind}, speaker:position {positionMs, durationMs},
 *                    speaker:ended, speaker:error {message}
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
      audio.src = url;
      const onMeta = () => {
        if (positionMs > 0) audio.currentTime = positionMs / 1000;
        if (autoplay) this.play();
      };
      audio.addEventListener("loadedmetadata", onMeta, { once: true });
      audio.load();
    });
    socket.on("speaker:pause", () => audio.pause());
    socket.on("speaker:resume", () => this.play());
    socket.on("speaker:seek", ({ positionMs }) => {
      audio.currentTime = positionMs / 1000;
    });
    socket.on("speaker:volume", ({ level }) => this.applyVolume(level));
    socket.on("speaker:gain", ({ queueId, gainDb = 0 }) => {
      if (queueId !== this.queueId) return;
      this.gainDb = gainDb;
      this.applyVolume(this.volume);
    });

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
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.started = false;
  }
}
