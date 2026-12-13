import React, { Component } from "react";
import { createPortal } from "react-dom";
import { AppContext } from "../AppContext";
import { UserAvatar } from "../Components/avatar";
import DrawingView from "../Components/DrawingView";
import { isActive } from "./statusTools";
import { pickNext, placeUnit, unitSize } from "./placement";
import "./status.css";

const IDLE_MS = 8000;
const STAY_MS = 5000;
const FADE_MS = 450;
const EVENTS = ["pointerdown", "touchstart", "touchmove", "wheel", "scroll", "keydown"];

const rectOf = (el, pad = 0) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left - pad, top: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
};

// After a few quiet seconds on Home, other people's statuses drift in as speech bubbles, one or two at a time
class Bubbles extends Component {
  static contextType = AppContext;

  state = { shown: [] };

  timers = new Set();
  idle = null;
  turn = 0;
  lastShown = {};
  serial = 0;

  later = (fn, ms) => {
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  };

  stopAll = () => {
    clearTimeout(this.idle);
    this.timers.forEach(clearTimeout);
    this.timers.clear();
  };

  rest = () => {
    this.stopAll();
    this.idle = setTimeout(this.begin, IDLE_MS);
  };

  touched = e => {
    if (e && e.target && e.target.closest && e.target.closest(".st-bub")) return;
    if (this.state.shown.length) this.setState({ shown: [] });
    this.rest();
  };

  blocked = () => document.hidden || this.context.overlayOpen;

  begin = () => {
    if (this.blocked()) return this.rest();
    this.next();
  };

  candidates = () => {
    const { statuses, users, userID } = this.context;
    const now = Date.now();
    return (users || []).filter(user => user.id !== userID && isActive(statuses[user.id], now));
  };

  next = () => {
    if (this.blocked()) return this.rest();
    const live = this.state.shown.filter(b => !b.leaving);
    const people = this.candidates();
    const limit = Math.random() < 0.5 ? 1 : 2;
    if (live.length >= limit || people.length === 0) return void this.later(this.next, 1500);

    const id = pickNext(people.map(p => p.id), this.lastShown, new Set(this.state.shown.map(b => b.userId)));
    if (id === null) return void this.later(this.next, 1500);
    this.lastShown[id] = this.turn++;

    const user = people.find(p => p.id === id);
    const rect = this.place(this.context.statuses[id]);
    if (rect) {
      const key = ++this.serial;
      this.setState(({ shown }) => ({ shown: [...shown, { key, userId: id, user, rect, leaving: false }] }));
      this.later(() => this.setLeaving(key), STAY_MS);
    }
    this.later(this.next, rect ? 1800 + Math.random() * 1800 : 600);
  };

  setLeaving = key => {
    this.setState(({ shown }) => ({ shown: shown.map(b => (b.key === key ? { ...b, leaving: true } : b)) }));
    this.later(() => this.setState(({ shown }) => ({ shown: shown.filter(b => b.key !== key) })), FADE_MS);
  };

  place = status => {
    const size = unitSize(status);
    const margin = 12;
    const header = document.querySelector(".mb-page-head");
    const chrome = document.querySelector(".mp") || document.querySelector(".tb");
    const top = (header ? header.getBoundingClientRect().bottom : 70) + 4;
    const bottom = (chrome ? chrome.getBoundingClientRect().top : window.innerHeight) - 8;
    const frame = rectOf(document.querySelector(".tb")) || { left: 0, w: window.innerWidth };
    const area = { left: frame.left + margin, top, w: frame.w - margin * 2, h: bottom - top };
    // The hero holds the play controls, so bubbles keep clear of the whole card
    const obstacles = [rectOf(document.querySelector(".hm-hero"), 8), ...this.state.shown.filter(b => !b.leaving).map(b => b.rect)].filter(Boolean);
    const rect = placeUnit({ size, area, obstacles });
    return rect && { ...rect, bubbleW: size.bubbleW };
  };

  open = userId => {
    this.setState({ shown: [] });
    this.rest();
    this.context.openProfile(userId);
  };

  componentDidMount() {
    EVENTS.forEach(name => window.addEventListener(name, this.touched, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", this.touched);
    this.rest();
  }

  componentDidUpdate() {
    if (this.context.overlayOpen && this.state.shown.length) this.setState({ shown: [] });
  }

  componentWillUnmount() {
    EVENTS.forEach(name => window.removeEventListener(name, this.touched, { capture: true }));
    document.removeEventListener("visibilitychange", this.touched);
    this.stopAll();
  }

  render() {
    const { statuses } = this.context;
    return createPortal(
      <div className="st-layer" aria-live="off">
        {this.state.shown.map(({ key, userId, user, rect, leaving }) => {
          const status = statuses[userId];
          if (!status) return null;
          return (
            <button
              key={key}
              type="button"
              className={`st-bub ${leaving ? "st-leaving" : ""}`}
              style={{ left: rect.left, top: rect.top, width: rect.w }}
              aria-label={`${user.name || "Guest"}: ${status.text || "drew something"}`}
              onClick={() => this.open(userId)}
            >
              <UserAvatar id={user.id} name={user.name} version={user.avatarVersion} size={36} />
              <span className="st-say" style={{ width: rect.bubbleW }}>
                {status.text && <span className="st-text">{status.text}</span>}
                {status.drawing && <DrawingView className="st-draw" drawing={status.drawing} />}
              </span>
            </button>
          );
        })}
      </div>,
      document.body
    );
  }
}

export default Bubbles;
