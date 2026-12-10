import { IoCamera } from "react-icons/io5";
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

// Value is { preset, file } for one of the faces or { icon } for an uploaded photo (already resized)
class AvatarPicker extends Component {
  state = { avatars: manifest ? manifest.avatars : [], processing: false, error: null };

  fileInput = React.createRef();

  unmounted = false;

  componentDidMount() {
    if (!manifest) loadAvatars().then(m => !this.unmounted && this.setState({ avatars: m.avatars }), () => {});
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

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
    const { value = {} } = this.props;
    const { avatars, processing, error } = this.state;

    return (
      <div className="ap">
        <div className="ap-grid" role="listbox" aria-label="Choose an avatar" aria-busy={processing}>
          {avatars.map(avatar => (
            <button
              type="button"
              key={avatar.id}
              role="option"
              aria-selected={value.preset === avatar.id}
              aria-label={avatar.name}
              title={avatar.name}
              className={`ap-tile ${value.preset === avatar.id ? "ap-on" : ""}`}
              onClick={() => this.props.onChange({ preset: avatar.id, file: avatar.file })}
            >
              <UserAvatar src={avatar.file} name={avatar.name} size="100%" />
            </button>
          ))}
          <button
            type="button"
            role="option"
            aria-selected={!!value.icon}
            aria-label="Upload your own photo"
            title="Upload your own photo"
            className={`ap-tile ap-upload ${value.icon ? "ap-on" : ""}`}
            style={value.icon ? { backgroundImage: `url(${value.icon})` } : null}
            disabled={processing}
            onClick={() => this.fileInput.current.click()}
          >
            {processing ? <span className="spinner" /> : !value.icon && <IoCamera />}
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
