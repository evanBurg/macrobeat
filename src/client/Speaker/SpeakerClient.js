/**
 * Speaker side of the playback protocol. Owns an <audio> element and a socket.
 *
 * server -> speaker: speaker:load {url, queueId, positionMs, autoplay}, speaker:pause,
 *                    speaker:resume, speaker:seek {positionMs}, speaker:volume {level}
 * speaker -> server: speaker:register {name}, speaker:position {positionMs, durationMs},
 *                    speaker:ended, speaker:error {message}
 */
export class SpeakerClient {
  constructor({ socket, name = "Browser speaker", onChange = () => {} }) {
    this.socket = socket;
    this.name = name;
    this.onChange = onChange;
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.queueId = null;
    this.blocked = false;
    this.started = false;
    this.timer = null;
  }

  start() {
    if (this.started) return;
    this.started = true;
    const { socket, audio } = this;

    const register = () => socket.emit("speaker:register", { name: this.name });
    socket.on("connect", register);
    if (socket.connected) register();

    socket.on("speaker:load", ({ url, queueId, positionMs = 0, autoplay = true }) => {
      this.queueId = queueId;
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
    socket.on("speaker:volume", ({ level }) => {
      audio.volume = Math.max(0, Math.min(1, level / 100));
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
