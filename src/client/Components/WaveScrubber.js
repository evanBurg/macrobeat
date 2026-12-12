import React, { Component } from "react";
import { axisOf } from "./axisLock";
import "./widgets.css";

const BAR = 3;
const GAP = 3;
const STEP = 5;
const HOLD_MS = 3000;

export const formatTime = s => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

const hash = str => {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
};

const rng = seed => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const makeHeights = (seed, count) => {
  const rand = rng(hash(String(seed || "macrobeat")));
  const out = [];
  let prev = 0.5;
  for (let i = 0; i < count; i++) {
    prev = prev * 0.45 + rand() * 0.55;
    const swell = 0.75 + 0.25 * Math.sin((i / count) * Math.PI * 3 + rand());
    out.push(Math.max(0.14, Math.min(1, (0.2 + prev * 0.8) * swell)));
  }
  return out;
};

class WaveScrubber extends Component {
  state = { width: 0, dragValue: null, pending: null, remaining: false };

  box = React.createRef();
  track = React.createRef();
  observer = null;
  pendingTimer = null;
  heights = [];
  heightsKey = "";

  measure = () => {
    const box = this.box.current;
    if (box && box.clientWidth !== this.state.width) this.setState({ width: box.clientWidth });
  };

  componentDidMount() {
    this.measure();
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(this.measure);
      this.observer.observe(this.box.current);
    }
  }

  componentWillUnmount() {
    if (this.observer) this.observer.disconnect();
    clearTimeout(this.pendingTimer);
  }

  componentDidUpdate(prevProps) {
    const { pending } = this.state;
    if (pending) {
      if (prevProps.seed !== this.props.seed) return this.clearPending();
      if (Math.abs(this.props.position - this.expected(pending)) < 2) this.clearPending();
    }
  }

  expected = pending =>
    pending.value + (this.props.ticking ? (performance.now() - pending.at) / 1000 : 0);

  clearPending = () => {
    clearTimeout(this.pendingTimer);
    this.setState({ pending: null });
  };

  commit = value => {
    const { duration, onSeek } = this.props;
    value = Math.max(0, Math.min(duration, value));
    onSeek(value);
    clearTimeout(this.pendingTimer);
    this.pendingTimer = setTimeout(this.clearPending, HOLD_MS);
    this.setState({ pending: { value, at: performance.now() }, dragValue: null });
  };

  valueAt = clientX => {
    const rect = this.track.current.getBoundingClientRect();
    const ratio = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    return Math.max(0, Math.min(1, ratio)) * this.props.duration;
  };

  touch = null;

  // A finger only scrubs once it moves sideways, so swiping up or down across the bar never seeks
  onPointerDown = e => {
    if (!this.props.duration || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (e.pointerType === "touch") {
      this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null };
      return;
    }
    this.track.current.setPointerCapture(e.pointerId);
    this.setState({ dragValue: this.valueAt(e.clientX) });
  };

  onPointerMove = e => {
    const touch = this.touch;
    if (touch && touch.id === e.pointerId && !touch.axis) {
      touch.axis = axisOf(e.clientX - touch.x, e.clientY - touch.y);
      if (touch.axis === "y") this.touch = null;
      if (touch.axis !== "x") return;
      this.track.current.setPointerCapture(e.pointerId);
    }
    if (this.state.dragValue !== null || (this.touch && this.touch.axis === "x")) this.setState({ dragValue: this.valueAt(e.clientX) });
  };

  onPointerUp = e => {
    const touch = this.touch;
    this.touch = null;
    if (touch && touch.id === e.pointerId && !touch.axis) return this.commit(this.valueAt(e.clientX));
    if (this.state.dragValue === null) return;
    this.commit(this.valueAt(e.clientX));
  };

  onPointerCancel = () => {
    this.touch = null;
    this.setState({ dragValue: null });
  };

  onKeyDown = e => {
    const { duration } = this.props;
    if (!duration) return;
    const now = this.displayed();
    const target =
      e.key === "ArrowLeft" || e.key === "ArrowDown" ? now - STEP :
      e.key === "ArrowRight" || e.key === "ArrowUp" ? now + STEP :
      e.key === "Home" ? 0 :
      e.key === "End" ? duration : null;
    if (target === null) return;
    e.preventDefault();
    this.commit(target);
  };

  displayed = () => {
    const { position, duration } = this.props;
    const { dragValue, pending } = this.state;
    const v = dragValue !== null ? dragValue : pending ? this.expected(pending) : position;
    return Math.max(0, duration > 0 ? Math.min(v, duration) : v);
  };

  getHeights = count => {
    const key = `${this.props.seed}:${count}`;
    if (key !== this.heightsKey) {
      this.heightsKey = key;
      this.heights = makeHeights(this.props.seed, count);
    }
    return this.heights;
  };

  render() {
    const { duration, readOnly } = this.props;
    const { width, dragValue, remaining } = this.state;
    const count = Math.max(8, Math.floor((width + GAP) / (BAR + GAP)));
    const heights = this.getHeights(count);
    const value = this.displayed();
    const pct = duration > 0 ? (value / duration) * 100 : 0;
    const dragging = dragValue !== null;
    const bars = heights.map((h, i) => <i key={i} style={{ height: `${h * 100}%` }} />);

    return (
      <div className="ws">
        <div
          className={`ws-track ${dragging ? "ws-drag" : ""} ${duration > 0 ? "" : "ws-off"} ${readOnly ? "ws-ro" : ""}`}
          ref={el => { this.track.current = el; this.box.current = el; }}
          role="slider"
          tabIndex={duration > 0 && !readOnly ? 0 : -1}
          aria-readonly={readOnly || undefined}
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.floor(duration)}
          aria-valuenow={Math.floor(value)}
          aria-valuetext={`${formatTime(value)} of ${formatTime(duration)}`}
          onPointerDown={readOnly ? undefined : this.onPointerDown}
          onPointerMove={readOnly ? undefined : this.onPointerMove}
          onPointerUp={readOnly ? undefined : this.onPointerUp}
          onPointerCancel={readOnly ? undefined : this.onPointerCancel}
          onKeyDown={readOnly ? undefined : this.onKeyDown}
        >
          <div className="ws-bars ws-dim">{bars}</div>
          <div className="ws-lit" style={{ transform: `translateX(${pct - 100}%)` }}>
            <div className="ws-bars" style={{ transform: `translateX(${100 - pct}%)` }}>{bars}</div>
          </div>
          <div className="ws-thumb" style={{ transform: `translateX(${(pct / 100) * width}px)` }}>
            {dragging && <span className="ws-bubble">{formatTime(value)}</span>}
          </div>
        </div>
        <div className="ws-times">
          <span>{formatTime(value)}</span>
          <button type="button" className="ws-total" onClick={() => this.setState({ remaining: !remaining })}>
            {remaining ? `-${formatTime(duration - value)}` : formatTime(duration)}
          </button>
        </div>
      </div>
    );
  }
}

export default WaveScrubber;
