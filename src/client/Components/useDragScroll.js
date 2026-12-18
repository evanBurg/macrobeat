import { useCallback, useEffect, useRef, useState } from "react";
import { PAGE, blendVelocity, edges, passedSlop, releaseVelocity, stepMomentum } from "./dragScroll";

// Mouse-only extras for a sideways scroller: drag with momentum and end tracking for arrow buttons.
// Touch and trackpads keep native scrolling.
export const useDragScroll = () => {
  const ref = useRef(null);
  const [ends, setEnds] = useState({ atStart: true, atEnd: true });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let drag = null;
    let coast = 0;
    let swallow = false;
    let measure = 0;

    const update = () => {
      measure = 0;
      const next = edges(el.scrollLeft, el.scrollWidth, el.clientWidth);
      setEnds(prev => (prev.atStart === next.atStart && prev.atEnd === next.atEnd ? prev : next));
    };
    const queueUpdate = () => {
      if (!measure) measure = requestAnimationFrame(update);
    };
    const release = () => el.classList.remove("dsr-dragging");
    const max = () => el.scrollWidth - el.clientWidth;
    const stopCoast = () => {
      cancelAnimationFrame(coast);
      coast = 0;
    };

    const glide = v => {
      let last = performance.now();
      const frame = now => {
        const step = stepMomentum(v, now - last);
        last = now;
        const before = el.scrollLeft;
        el.scrollLeft -= step.dx;
        v = step.v;
        if (v === 0 || el.scrollLeft === before) {
          coast = 0;
          return release();
        }
        coast = requestAnimationFrame(frame);
      };
      coast = requestAnimationFrame(frame);
    };

    const onMove = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved) {
        if (!passedSlop(dx, e.clientY - drag.y)) return;
        drag.moved = true;
        el.classList.add("dsr-dragging");
        window.getSelection()?.removeAllRanges();
      }
      const now = performance.now();
      drag.v = blendVelocity(drag.v, e.clientX - drag.lastX, now - drag.lastT);
      drag.lastX = e.clientX;
      drag.lastT = now;
      el.scrollLeft = drag.left - dx;
    };

    const onUp = e => {
      if (!drag || e.pointerId !== drag.id) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      const { moved, v, lastT } = drag;
      drag = null;
      if (!moved) return;
      swallow = true;
      // No click follows if the mouse was released outside the row
      setTimeout(() => (swallow = false), 0);
      const speed = e.type === "pointercancel" ? 0 : releaseVelocity(v, performance.now() - lastT);
      if (speed) glide(speed);
      else release();
    };

    const onDown = e => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      stopCoast();
      release();
      const now = performance.now();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.scrollLeft, lastX: e.clientX, lastT: now, v: 0, moved: false };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };

    const onClick = e => {
      if (!swallow) return;
      swallow = false;
      e.preventDefault();
      e.stopPropagation();
    };

    const noNativeDrag = e => e.preventDefault();

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("click", onClick, true);
    el.addEventListener("dragstart", noNativeDrag);
    el.addEventListener("scroll", queueUpdate, { passive: true });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(queueUpdate);
    resize?.observe(el);
    const mutate = new MutationObserver(queueUpdate);
    mutate.observe(el, { childList: true });
    update();

    return () => {
      stopCoast();
      cancelAnimationFrame(measure);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("dragstart", noNativeDrag);
      el.removeEventListener("scroll", queueUpdate);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      resize?.disconnect();
      mutate.disconnect();
    };
  }, []);

  const page = useCallback(dir => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * PAGE, behavior: "smooth" });
  }, []);

  return { ref, ...ends, page };
};
