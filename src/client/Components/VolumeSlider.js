import React, { Component } from "react";
import { IoVolumeLow, IoVolumeHigh, IoVolumeMute } from "react-icons/io5";
import { axisOf } from "./axisLock";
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

  input = React.createRef();
  touch = null;

  onInput = e => this.setValue(Number(e.target.value));

  setValue = value => {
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

  // Touch is handled here instead of by the browser so a finger has to slide sideways to change the volume;
  // taps and swipes up or down across it leave it alone
  componentDidMount() {
    const el = this.input.current;
    el.addEventListener("touchstart", this.onTouchStart, { passive: false });
    el.addEventListener("touchmove", this.onTouchMove, { passive: false });
    el.addEventListener("touchend", this.onTouchEnd);
    el.addEventListener("touchcancel", this.onTouchEnd);
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
    const el = this.input.current;
    el.removeEventListener("touchstart", this.onTouchStart);
    el.removeEventListener("touchmove", this.onTouchMove);
    el.removeEventListener("touchend", this.onTouchEnd);
    el.removeEventListener("touchcancel", this.onTouchEnd);
  }

  onTouchStart = e => {
    if (e.touches.length !== 1) return;
    e.preventDefault();
    this.touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null };
  };

  onTouchMove = e => {
    const touch = this.touch;
    if (!touch) return;
    const point = e.touches[0];
    if (!touch.axis) {
      touch.axis = axisOf(point.clientX - touch.x, point.clientY - touch.y);
      if (touch.axis === "y") this.touch = null;
      if (touch.axis !== "x") return;
    }
    e.preventDefault();
    const rect = this.input.current.getBoundingClientRect();
    const ratio = rect.width > 0 ? (point.clientX - rect.left) / rect.width : 0;
    this.setValue(Math.round(Math.max(0, Math.min(1, ratio)) * 100));
  };

  onTouchEnd = () => {
    if (this.touch && this.touch.axis === "x") this.send();
    this.touch = null;
  };

  render() {
    const { value } = this.state;
    const Icon = value === 0 ? IoVolumeMute : value < 50 ? IoVolumeLow : IoVolumeHigh;
    return (
      <div className="vol">
        <Icon className="vol-icon" />
        <input
          ref={this.input}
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
