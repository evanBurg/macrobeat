import React, { Component } from "react";
import { IoAdd, IoClose, IoRemove } from "react-icons/io5";
import { motion } from "motion/react";
import { Header } from "../Components/WrapperComponents";
import { AppContext } from "../AppContext";
import SpeakerPicker from "../NowPlaying/SpeakerPicker";
import { percentLabel } from "../Party/partyTools";
import { ScrollLock, overlay } from "../Components/motion";
import { BackClose } from "../Components/backStack";
import "../People/People.css";

const TOGGLES = [
  { key: "fairQueue", label: "Fair queue", hint: "Songs from different people take turns." },
  { key: "playNextLimit", label: "Limit Play Next", hint: "Guests can only jump the queue a few times. Hosts aren't limited." },
  { key: "voteSkip", label: "Vote to skip", hint: "Guests can vote to skip the current song." },
  { key: "guestsCanPause", label: "Guests can pause", hint: "Let everyone play and pause the music. Hosts always can." },
  { key: "lyrics", label: "Lyrics", hint: "Show synced lyrics on Now Playing and the TV." },
  { key: "autoplaySimilar", label: "Similar songs when the queue ends", hint: "Keep the music going with a related song." },
  { key: "normalizeVolume", label: "Even out volume", hint: "Turns down songs that were mastered extra loud." },
  { key: "blockDuplicates", label: "Block duplicates", hint: "Guests can't add a song that's already coming up." },
  { key: "showJoinUrl", label: "Show join link on the TV", hint: "Show the address as text under the QR code." },
  { key: "chatOnTv", label: "Chat on the TV", hint: "Chat messages float up the TV screen. Whispers never show." }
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

  state = { percent: null, min: null, count: null, minutes: null };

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

  renderStepper({ label, hint, value, min, max, step, unit, settingKey, draft, less, more }) {
    return (
      <div className="se-row">
        <span className="se-text">
          <span className="se-label">{label}</span>
          <span className="se-hint">{hint}</span>
        </span>
        <div className="se-stepper" role="group" aria-label={label}>
          <button type="button" aria-label={less} title={less} disabled={value <= min} onClick={() => this.commit(settingKey, draft, value - step)}><IoRemove /></button>
          <span className="se-step-value" aria-live="polite">{value}{unit}</span>
          <button type="button" aria-label={more} title={more} disabled={value >= max} onClick={() => this.commit(settingKey, draft, value + step)}><IoAdd /></button>
        </div>
      </div>
    );
  }

  renderLimit(settings) {
    return (
      <>
        {this.renderStepper({
          label: "Play Nexts allowed",
          hint: "How many each guest gets.",
          value: this.state.count ?? settings.playNextLimitCount,
          min: 1,
          max: 10,
          step: 1,
          settingKey: "playNextLimitCount",
          draft: "count",
          less: "Fewer Play Nexts",
          more: "More Play Nexts"
        })}
        {this.renderStepper({
          label: "Per this many minutes",
          hint: "How long before a use comes back.",
          value: this.state.minutes ?? settings.playNextLimitMinutes,
          min: 5,
          max: 120,
          step: 5,
          unit: " min",
          settingKey: "playNextLimitMinutes",
          draft: "minutes",
          less: "Shorter time",
          more: "Longer time"
        })}
      </>
    );
  }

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
            <button type="button" aria-label="Fewer votes" title="Fewer votes" disabled={min <= 1} onClick={() => this.commit("voteSkipMin", "min", min - 1)}><IoRemove /></button>
            <span className="se-step-value" aria-live="polite">{min}</span>
            <button type="button" aria-label="More votes" title="More votes" disabled={min >= 20} onClick={() => this.commit("voteSkipMin", "min", min + 1)}><IoAdd /></button>
          </div>
        </div>
      </>
    );
  }

  render() {
    const { settings, capabilities, setSetting, speakers, socket } = this.context;
    const loudnessOff = !capabilities.loudness;
    return (
      <motion.div {...overlay().panel} className="pp">
        <ScrollLock />
        <BackClose onClose={this.props.close} />
        <button type="button" className="se-close" aria-label="Close party settings" title="Close party settings" onClick={this.props.close}>
          <IoClose />
        </button>
        <Header className="pp-title">Party settings</Header>
        <div className="se-group">
          {TOGGLES.map(({ key, label, hint }) => {
            const disabled = key === "normalizeVolume" && loudnessOff;
            return (
              <React.Fragment key={key}>
                <Row label={label} hint={disabled ? "Needs ffmpeg on the server" : hint} on={disabled ? false : settings[key]} disabled={disabled} onToggle={() => setSetting(key, !settings[key])} />
                {key === "playNextLimit" && settings.playNextLimit && this.renderLimit(settings)}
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
      </motion.div>
    );
  }
}

export default PartySettings;
