import React, { Component } from "react";
import { IoAdd, IoRemove } from "react-icons/io5";
import { AppContext } from "../AppContext";
import SpeakerPicker from "../NowPlaying/SpeakerPicker";
import { percentLabel } from "../Party/partyTools";

const TOGGLES = [
  { key: "fairQueue", label: "Fair queue", hint: "Songs from different people take turns." },
  { key: "voteSkip", label: "Vote to skip", hint: "Guests can vote to skip the current song." },
  { key: "lyrics", label: "Lyrics", hint: "Show synced lyrics on Now Playing and the TV." },
  { key: "autoplaySimilar", label: "Similar songs when the queue ends", hint: "Keep the music going with a related song." },
  { key: "normalizeVolume", label: "Even out volume", hint: "Quiet and loud songs play at a similar level." },
  { key: "blockDuplicates", label: "Block duplicates", hint: "Guests can't add a song that's already coming up." }
];

const SLIDER_DELAY = 300;

const Row = ({ label, hint, on, disabled, onToggle }) => (
  <button type="button" role="switch" aria-checked={on} disabled={disabled} className="se-row se-toggle" onClick={onToggle}>
    <span className="se-text">
      <span className="se-label">{label}</span>
      <span className="se-hint">{hint}</span>
    </span>
    <span className={`se-switch ${on ? "se-switch-on" : ""}`} aria-hidden="true"><i /></span>
  </button>
);

class PartySettings extends Component {
  static contextType = AppContext;

  state = { percent: null, min: null };

  timers = {};

  componentWillUnmount() {
    Object.values(this.timers).forEach(clearTimeout);
  }

  // Waits for the host to settle on a value before sending
  commit = (key, draft, value) => {
    this.setState({ [draft]: value });
    clearTimeout(this.timers[key]);
    this.timers[key] = setTimeout(() => {
      this.context.setSetting(key, value);
      this.setState({ [draft]: null });
    }, SLIDER_DELAY);
  };

  renderVote(settings) {
    const percent = this.state.percent ?? settings.voteSkipPercent;
    const min = this.state.min ?? settings.voteSkipMin;
    return (
      <>
        <div className="se-row se-slider">
          <div className="se-line">
            <span className="se-label">Votes needed</span>
            <span className="se-value">{percentLabel(percent)}</span>
          </div>
          <input
            className="vol-range"
            type="range"
            min={10}
            max={100}
            step={5}
            value={percent}
            aria-label="Votes needed"
            aria-valuetext={percentLabel(percent)}
            style={{ "--fill": `${((percent - 10) / 90) * 100}%` }}
            onChange={e => this.commit("voteSkipPercent", "percent", Number(e.target.value))}
          />
          <span className="se-hint">Share of the people here who must vote.</span>
        </div>
        <div className="se-row">
          <span className="se-text">
            <span className="se-label">Minimum votes</span>
            <span className="se-hint">Never skip with fewer votes than this.</span>
          </span>
          <div className="se-stepper" role="group" aria-label="Minimum votes">
            <button type="button" aria-label="Fewer votes" disabled={min <= 1} onClick={() => this.commit("voteSkipMin", "min", min - 1)}><IoRemove /></button>
            <span className="se-step-value" aria-live="polite">{min}</span>
            <button type="button" aria-label="More votes" disabled={min >= 20} onClick={() => this.commit("voteSkipMin", "min", min + 1)}><IoAdd /></button>
          </div>
        </div>
      </>
    );
  }

  render() {
    const { settings, capabilities, setSetting, speakers, socket } = this.context;
    const loudnessOff = !capabilities.loudness;
    return (
      <>
        <div className="se-title">Party settings</div>
        <div className="se-group">
          {TOGGLES.map(({ key, label, hint }) => {
            const disabled = key === "normalizeVolume" && loudnessOff;
            return (
              <React.Fragment key={key}>
                <Row label={label} hint={disabled ? "Needs ffmpeg on the server" : hint} on={disabled ? false : settings[key]} disabled={disabled} onToggle={() => setSetting(key, !settings[key])} />
                {key === "voteSkip" && settings.voteSkip && this.renderVote(settings)}
              </React.Fragment>
            );
          })}
          {speakers.length > 1 && (
            <div className="se-row se-speakers">
              <SpeakerPicker speakers={speakers} socket={socket} />
            </div>
          )}
        </div>
      </>
    );
  }
}

export default PartySettings;
