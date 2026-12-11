import { IoCamera, IoDice } from "react-icons/io5";
import React, { Component } from "react";
import { UserAvatar } from "./avatar";
import { resizeAvatar } from "./imageResize";
import { wrap, nearestSlot, flingTarget, glide, velocityOf, bubbleLook } from "./ringPhysics";
import "./avatarPicker.css";

// Shared between visits so the grid appears instantly
let manifest = null;

export const loadAvatars = async () => {
  if (manifest) return manifest;
  const response = await fetch("/api/avatars");
  if (!response.ok) throw new Error(`Avatars ${response.status}`);
  manifest = await response.json();
  return manifest;
};

let emojiCredit = null;

const loadEmojiCredit = async () => {
  if (emojiCredit) return emojiCredit;
  const response = await fetch("/img/emoji/emoji.json");
  if (!response.ok) throw new Error(`Emoji ${response.status}`);
  emojiCredit = (await response.json()).credit;
  return emojiCredit;
};

// Attribution the art licenses require; shown once at the foot of a screen that offers the faces
export class AvatarCredits extends Component {
  state = { credits: manifest ? manifest.credits : [], emoji: emojiCredit };

  unmounted = false;

  componentDidMount() {
    if (!manifest) loadAvatars().then(m => !this.unmounted && this.setState({ credits: m.credits }), () => {});
    if (!emojiCredit) loadEmojiCredit().then(emoji => !this.unmounted && this.setState({ emoji }), () => {});
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

  render() {
    const { credits, emoji } = this.state;
    const hasAvatars = credits && credits.length > 0;
    if (!hasAvatars && !emoji) return null;
    return (
      <div className={`ap-credits ${this.props.className || ""}`}>
        {hasAvatars && (
          <>
            Avatar art:{" "}
            {credits.map((credit, i) => (
              <span key={credit.style}>
                {i > 0 && ", "}
                <a href={credit.source} target="_blank" rel="noreferrer">{credit.style}</a> by {credit.artist} ({credit.license})
              </span>
            ))}
          </>
        )}
        {hasAvatars && emoji && " · "}
        {emoji && (
          <span>
            Emoji: <a href={emoji.source} target="_blank" rel="noreferrer">{emoji.name}</a> ({emoji.license.replace("-", " ")})
          </span>
        )}
      </div>
    );
  }
}

const SLOT = 76;
const TAP_SLOP = 6;
const WHEEL_SETTLE_MS = 140;

// Value is { preset, file } for one of the faces or { icon } for an uploaded photo (already resized).
// The faces sit on an endless ring: drag or fling it and it glides to a stop on a face, which becomes the pick.
// Only the bubbles on screen exist; each frame just moves them with transforms, so nothing re-renders while it spins.
class AvatarPicker extends Component {
  state = { avatars: manifest ? manifest.avatars : [], processing: false, error: null, base: 0, width: 0 };

  fileInput = React.createRef();

  stage = React.createRef();

  bubbles = new Map();

  pos = 0;

  unmounted = false;

  componentDidMount() {
    if (!manifest) loadAvatars().then(m => !this.unmounted && this.setState({ avatars: m.avatars }), () => {});
    const stage = this.stage.current;
    this.resize = new ResizeObserver(() => this.setState({ width: stage.clientWidth }));
    this.resize.observe(stage);
    stage.addEventListener("wheel", this.onWheel, { passive: false });
    this.placeAtSelected();
  }

  // Follow a pick made elsewhere (the face the server assigned, an upload); one made by spinning is already in place
  componentDidUpdate(prevProps, prevState) {
    const count = this.items().length;
    const before = prevProps.value || {};
    const now = this.props.value || {};
    const listChanged = prevState.avatars.length !== this.state.avatars.length || !!before.icon !== !!now.icon;
    const pickChanged = before.preset !== now.preset || before.icon !== now.icon;
    if (count && (listChanged || (pickChanged && wrap(Math.round(this.pos), count) !== this.matchIndex()))) this.placeAtSelected();
    this.paint();
  }

  componentWillUnmount() {
    this.unmounted = true;
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.glideFrame);
    clearTimeout(this.wheelTimer);
    this.resize.disconnect();
    this.stage.current.removeEventListener("wheel", this.onWheel);
  }

  // The uploaded photo, when there is one, leads the ring
  items() {
    const { value = {} } = this.props;
    const faces = this.state.avatars.map(avatar => ({ key: avatar.id, file: avatar.file, name: avatar.name, pick: { preset: avatar.id, file: avatar.file } }));
    return value.icon ? [{ key: "upload", file: value.icon, name: "Your photo", pick: { icon: value.icon } }, ...faces] : faces;
  }

  // -1 until something is picked
  matchIndex() {
    const { value = {} } = this.props;
    return this.items().findIndex(item => (value.icon ? item.key === "upload" : item.key === value.preset));
  }

  placeAtSelected() {
    const count = this.items().length;
    if (!count) return;
    this.stop();
    this.pos = nearestSlot(this.pos, Math.max(0, this.matchIndex()), count);
    this.paint();
  }

  // Lay out the bubbles for the current position; a new whole bubble in the middle re-renders the edges
  paint = () => {
    for (const [slot, node] of this.bubbles) {
      const offset = slot - this.pos;
      const { scale, opacity } = bubbleLook(offset);
      node.style.transform = `translate3d(${(offset * SLOT).toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
      node.style.opacity = opacity.toFixed(3);
    }
    const base = Math.round(this.pos);
    if (base !== this.state.base) this.setState({ base });
  };

  schedulePaint = () => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.paint);
  };

  stop() {
    cancelAnimationFrame(this.glideFrame);
    this.glideFrame = null;
  }

  glideTo(target) {
    this.stop();
    this.target = target;
    const from = this.pos;
    const started = performance.now();
    const step = now => {
      this.pos = glide(from, target, now - started);
      if (Math.abs(this.pos - target) < 0.002) {
        this.pos = target;
        this.glideFrame = null;
        this.paint();
        this.settle();
        return;
      }
      this.paint();
      this.glideFrame = requestAnimationFrame(step);
    };
    this.glideFrame = requestAnimationFrame(step);
  }

  // Only a person's own spin or tap picks a face; loading never does
  settle() {
    const items = this.items();
    if (!this.touched || !items.length) return;
    const index = wrap(Math.round(this.pos), items.length);
    if (index !== this.matchIndex()) this.props.onChange(items[index].pick);
  }

  onPointerDown = event => {
    if (event.button > 0) return;
    this.touched = true;
    this.stop();
    this.drag = { id: event.pointerId, x: event.clientX, from: this.pos, moved: false, samples: [{ t: event.timeStamp, x: event.clientX }] };
  };

  onPointerMove = event => {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > TAP_SLOP) {
      drag.moved = true;
      // Keep getting moves when the finger leaves the ring; some browsers refuse for odd pointers, which is fine
      try {
        this.stage.current.setPointerCapture(event.pointerId);
      } catch {
        // not captured: moves outside the ring are just missed
      }
    }
    if (!drag.moved) return;
    drag.samples.push({ t: event.timeStamp, x: event.clientX });
    if (drag.samples.length > 20) drag.samples.shift();
    this.pos = drag.from - dx / SLOT;
    this.schedulePaint();
  };

  // A tap glides the tapped bubble to the middle; a fling carries on and slows to a stop
  onPointerUp = event => {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    this.drag = null;
    if (!drag.moved) {
      const rect = this.stage.current.getBoundingClientRect();
      return this.glideTo(Math.round(this.pos + (event.clientX - rect.left - rect.width / 2) / SLOT));
    }
    drag.samples.push({ t: event.timeStamp, x: event.clientX });
    this.glideTo(flingTarget(this.pos, -velocityOf(drag.samples) / SLOT));
  };

  // The browser took over (a vertical page scroll): land on the nearest face
  onPointerCancel = () => {
    if (!this.drag) return;
    this.drag = null;
    this.glideTo(Math.round(this.pos));
  };

  onWheel = event => {
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    event.preventDefault();
    this.touched = true;
    this.stop();
    this.pos += delta / SLOT;
    this.schedulePaint();
    clearTimeout(this.wheelTimer);
    this.wheelTimer = setTimeout(() => this.glideTo(Math.round(this.pos)), WHEEL_SETTLE_MS);
  };

  // Quick presses add up: each one moves on from where the last was heading
  step = by => {
    this.touched = true;
    this.glideTo((this.glideFrame ? this.target : Math.round(this.pos)) + by);
  };

  surprise = () => {
    const count = this.items().length;
    if (count < 2) return;
    this.touched = true;
    const current = wrap(Math.round(this.pos), count);
    const next = (current + 1 + Math.floor(Math.random() * (count - 1))) % count;
    this.glideTo(nearestSlot(this.pos, next, count));
  };

  onKeyDown = event => {
    if (event.key === "ArrowLeft") this.step(-1);
    else if (event.key === "ArrowRight") this.step(1);
    else return;
    event.preventDefault();
  };

  onFile = async event => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    this.setState({ processing: true, error: null });
    try {
      const icon = await resizeAvatar(file);
      if (!this.unmounted) this.props.onChange({ icon });
    } catch (e) {
      if (!this.unmounted) this.setState({ error: e.message });
    }
    if (!this.unmounted) this.setState({ processing: false });
  };

  render() {
    const { processing, error, base, width } = this.state;
    const items = this.items();
    const reach = Math.ceil((width || 400) / 2 / SLOT) + 1;
    const slots = items.length ? Array.from({ length: reach * 2 + 1 }, (_, i) => base - reach + i) : [];

    return (
      <div className="ap">
        <div
          className="ap-stage"
          ref={this.stage}
          role="listbox"
          aria-label="Choose an avatar"
          aria-busy={processing}
          tabIndex={0}
          onKeyDown={this.onKeyDown}
          onPointerDown={this.onPointerDown}
          onPointerMove={this.onPointerMove}
          onPointerUp={this.onPointerUp}
          onPointerCancel={this.onPointerCancel}
        >
          {slots.map(slot => {
            const item = items[wrap(slot, items.length)];
            return (
              <div
                key={slot}
                ref={node => (node ? this.bubbles.set(slot, node) : this.bubbles.delete(slot))}
                role="option"
                aria-selected={slot === base}
                aria-hidden={slot !== base}
                aria-label={item.name}
                className="ap-bubble"
              >
                <UserAvatar src={item.file} name={item.name} size="100%" />
              </div>
            );
          })}
          <i className="ap-ring" aria-hidden="true" />
        </div>
        <div className="ap-buttons">
          <button type="button" className="mb-button ap-btn" disabled={processing} onClick={() => this.fileInput.current.click()}>
            {processing ? <span className="spinner" /> : <IoCamera />} Upload photo
          </button>
          <button type="button" className="mb-button ap-btn" onClick={this.surprise}>
            <IoDice /> Surprise me
          </button>
        </div>
        <input ref={this.fileInput} type="file" accept="image/*" hidden onChange={this.onFile} />
        {processing && <div className="ap-note" role="status">Processing photo…</div>}
        {error && <div className="ap-note ap-error" role="alert">{error}</div>}
      </div>
    );
  }
}

export default AvatarPicker;
