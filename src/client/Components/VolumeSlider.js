import React, { Component } from "react";
import { IoVolumeLow, IoVolumeHigh, IoVolumeMute } from "react-icons/io5";
import "./widgets.css";

const THROTTLE = 150;
const HOLD = 1200;

// Sends while dragging (throttled) and always once more on release; ignores echoes while the user is touching it
class VolumeSlider extends Component {
  state = { value: this.props.value };

  lastSent = -1;
  lastSentAt = 0;
  lastInput = 0;
  timer = null;

  send = () => {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.state.value === this.lastSent) return;
    this.lastSent = this.state.value;
    this.lastSentAt = performance.now();
    this.props.onChange(this.state.value);
  };

  onInput = e => {
    const value = Number(e.target.value);
    this.lastInput = performance.now();
    this.setState({ value }, () => {
      const wait = THROTTLE - (performance.now() - this.lastSentAt);
      if (wait <= 0) this.send();
      else if (!this.timer) this.timer = setTimeout(this.send, wait);
    });
  };

  componentDidUpdate(prevProps) {
    if (prevProps.value !== this.props.value && performance.now() - this.lastInput > HOLD) {
      this.setState({ value: this.props.value });
    }
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
  }

  render() {
    const { value } = this.state;
    const Icon = value === 0 ? IoVolumeMute : value < 50 ? IoVolumeLow : IoVolumeHigh;
    return (
      <div className="vol">
        <Icon className="vol-icon" />
        <input
          className="vol-range"
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          aria-label="Volume"
          style={{ "--fill": `${value}%` }}
          onChange={this.onInput}
          onPointerUp={this.send}
          onPointerCancel={this.send}
          onKeyUp={this.send}
          onBlur={this.send}
        />
        <span className="vol-value">{value}</span>
      </div>
    );
  }
}

export default VolumeSlider;
