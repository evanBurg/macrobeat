import React, { useEffect, useRef } from "react";
import { IoChevronUp } from "react-icons/io5";
import { THRESHOLD, atBottom, progressOf, reached, shiftFor } from "./pullMath";
import { axisOf } from "../Components/axisLock";

const SETTLE_MS = 160;
// Drags that start on these keep their own gestures
// The seek bar and volume only take sideways drags, so up and down swipes on them still pull
const OWN_GESTURE = ".np-grab, .ly, input:not(.vol-range)";

// The Now Playing scroller: pulling past the bottom rubber-bands the content and opens the queue on release
const PullToQueue = ({ onOpen, children }) => {
  const scroller = useRef(null);
  const inner = useRef(null);
  const hint = useRef(null);
  const open = useRef(onOpen);
  open.current = onOpen;

  useEffect(() => {
    const el = scroller.current;
    const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let startX = 0;
    let startY = 0;
    let axis = null;
    let armed = false;
    let pull = 0;
    let wheelOn = false;
    let timer = null;

    const show = raw => {
      pull = raw;
      inner.current.style.transition = "none";
      inner.current.style.transform = reduced() || raw <= 0 ? "" : `translate3d(0, ${-shiftFor(raw)}px, 0)`;
      hint.current.style.setProperty("--p", progressOf(raw));
      hint.current.dataset.ready = reached(raw) ? "1" : "";
    };

    const release = () => {
      const fire = reached(pull);
      armed = false;
      wheelOn = false;
      pull = 0;
      inner.current.style.transition = "";
      inner.current.style.transform = "";
      hint.current.style.setProperty("--p", 0);
      hint.current.dataset.ready = "";
      if (fire) open.current();
    };

    const onTouchStart = e => {
      armed = e.touches.length === 1 && atBottom(el) && !e.target.closest(OWN_GESTURE);
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      axis = null;
    };
    const onTouchMove = e => {
      if (!armed) return;
      const dy = startY - e.touches[0].clientY;
      if (!axis) {
        axis = axisOf(e.touches[0].clientX - startX, dy);
        if (!axis) return;
        if (axis === "x") {
          armed = false;
          return;
        }
      }
      if (dy <= 0 && pull <= 0) return;
      if (e.cancelable) e.preventDefault();
      show(Math.max(dy, 0));
    };
    const onTouchEnd = () => {
      if (armed) release();
    };

    // The bottom check happens once per wheel burst so a flick that merely arrives at the end never counts
    const onWheel = e => {
      if (!wheelOn) {
        if (timer || e.deltaY <= 0 || !atBottom(el) || e.target.closest(OWN_GESTURE)) {
          clearTimeout(timer);
          timer = setTimeout(() => (timer = null), SETTLE_MS);
          return;
        }
        wheelOn = true;
      }
      e.preventDefault();
      show(Math.max(pull + e.deltaY * 0.5, 0));
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        release();
      }, SETTLE_MS);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimeout(timer);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("wheel", onWheel);
    };
  }, []);

  return (
    <>
      <div className="np-scroll" ref={scroller}>
        <div className="np-pull" ref={inner}>{children}</div>
      </div>
      <div className="np-pull-hint" ref={hint} aria-hidden="true" style={{ "--p": 0 }}>
        <span className="np-pull-ring"><IoChevronUp /></span>
        <span className="np-pull-text" />
      </div>
    </>
  );
};

export default PullToQueue;
