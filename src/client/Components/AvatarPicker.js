import { IoCamera, IoDice } from "react-icons/io5";
import React, { Component } from "react";
import { UserAvatar } from "./avatar";
import { resizeAvatar } from "./imageResize";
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

const COPIES = 5;
const MIDDLE = 2;
const SETTLE_MS = 140;

// Value is { preset, file } for one of the faces or { icon } for an uploaded photo (already resized).
// The faces sit on an endless ring of bubbles: whichever stops under the ring in the middle is the pick.
// The ring is the list five times over; once scrolling settles it jumps back to the same face in the middle copy,
// a jump the eye can't see because every copy looks the same.
class AvatarPicker extends Component {
  state = { avatars: manifest ? manifest.avatars : [], processing: false, error: null };

  fileInput = React.createRef();

  rail = React.createRef();

  unmounted = false;

  componentDidMount() {
    if (!manifest) loadAvatars().then(m => !this.unmounted && this.setState({ avatars: m.avatars }), () => {});
    this.center(false);
  }

  // Follow a pick made elsewhere (the face the server assigned, an upload); a pick from scrolling is already centred
  componentDidUpdate(prevProps, prevState) {
    const before = prevProps.value || {};
    const now = this.props.value || {};
    const avatarsArrived = prevState.avatars.length === 0 && this.state.avatars.length > 0;
    if (avatarsArrived || before.preset !== now.preset || before.icon !== now.icon) this.center(false);
  }

  componentWillUnmount() {
    this.unmounted = true;
    clearTimeout(this.settleTimer);
    cancelAnimationFrame(this.frame);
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

  selectedIndex() {
    return Math.max(0, this.matchIndex());
  }

  // Move without any animation, even where "instant" isn't supported, and without snap pulling it elsewhere
  jump(left) {
    const rail = this.rail.current;
    rail.style.scrollSnapType = "none";
    rail.scrollLeft = left;
    void rail.offsetWidth;
    rail.style.scrollSnapType = "";
    this.paint();
  }

  // Scroll so face `index` sits in the centre: by default the middle copy's, or with `near` whichever copy is closest
  center(smooth, index = this.selectedIndex(), near = false) {
    const rail = this.rail.current;
    const count = this.items().length;
    if (!rail || !count) return;
    const middle = rail.scrollLeft + rail.clientWidth / 2;
    const copies = Array.from({ length: COPIES }, (_, copy) => rail.children[copy * count + index]).filter(Boolean);
    const node = near
      ? copies.reduce((a, b) => (Math.abs(b.offsetLeft + b.offsetWidth / 2 - middle) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - middle) ? b : a))
      : copies[MIDDLE];
    if (!node) return;
    const left = node.offsetLeft + node.offsetWidth / 2 - rail.clientWidth / 2;
    if (smooth) rail.scrollTo({ left, behavior: "smooth" });
    else this.jump(left);
  }

  // Bubbles grow toward the middle and fade toward the edges
  paint = () => {
    const rail = this.rail.current;
    if (!rail) return;
    const middle = rail.scrollLeft + rail.clientWidth / 2;
    for (const node of rail.children) {
      const away = Math.min(Math.abs(node.offsetLeft + node.offsetWidth / 2 - middle) / node.offsetWidth, 3);
      node.style.setProperty("--away", away.toFixed(3));
    }
  };

  onScroll = () => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.paint);
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(this.settle, SETTLE_MS);
  };

  // Pick whatever stopped in the middle, then hop back to the same face in the middle copy
  settle = () => {
    const rail = this.rail.current;
    const items = this.items();
    if (!rail || !items.length) return;
    if (!this.touched) return;
    const middle = rail.scrollLeft + rail.clientWidth / 2;
    let nearest = 0;
    let best = Infinity;
    [...rail.children].forEach((node, i) => {
      const distance = Math.abs(node.offsetLeft + node.offsetWidth / 2 - middle);
      if (distance < best) [best, nearest] = [distance, i];
    });
    const index = nearest % items.length;
    const copy = Math.floor(nearest / items.length);
    if (copy !== MIDDLE) {
      const copyWidth = rail.children[items.length].offsetLeft - rail.children[0].offsetLeft;
      this.jump(rail.scrollLeft + (MIDDLE - copy) * copyWidth);
    }
    if (index !== this.matchIndex()) this.props.onChange(items[index].pick);
  };

  // Only a person's own scroll or tap picks a face; loading and re-centring never do
  touch = () => {
    this.touched = true;
  };

  step = by => {
    this.touch();
    const count = this.items().length;
    if (count) this.center(true, (this.selectedIndex() + by + count) % count, true);
  };

  surprise = () => {
    this.touch();
    const count = this.items().length;
    if (count < 2) return;
    const current = this.selectedIndex();
    const next = (current + 1 + Math.floor(Math.random() * (count - 1))) % count;
    this.center(true, next, true);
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
    const { processing, error } = this.state;
    const items = this.items();
    const selected = this.selectedIndex();
    const ring = Array.from({ length: COPIES }, (_, copy) => items.map((item, i) => ({ ...item, copy, i }))).flat();

    return (
      <div className="ap">
        <div className="ap-stage">
          <div className="ap-rail" ref={this.rail} role="listbox" aria-label="Choose an avatar" aria-busy={processing} tabIndex={0} onScroll={this.onScroll} onKeyDown={this.onKeyDown} onPointerDown={this.touch} onWheel={this.touch} onTouchStart={this.touch}>
            {ring.map(item => (
              <button
                type="button"
                key={`${item.copy}-${item.key}`}
                role="option"
                aria-selected={item.copy === MIDDLE && item.i === selected}
                aria-hidden={item.copy !== MIDDLE}
                tabIndex={-1}
                aria-label={item.name}
                className="ap-bubble"
                onClick={() => {
                  this.touch();
                  this.center(true, item.i, true);
                }}
              >
                <UserAvatar src={item.file} name={item.name} size="100%" />
              </button>
            ))}
          </div>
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
