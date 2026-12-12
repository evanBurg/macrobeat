import React, { useEffect, useRef } from "react";
import { IoReorderTwo } from "react-icons/io5";
import "../NowPlaying/PlayingQueue.css";

// Only the handle reorders, so the rest of the row is free to swipe
const DragHandle = ({ dragHandleProps }) => {
  const el = useRef(null);
  useEffect(() => {
    const node = el.current;
    const stop = e => e.stopPropagation();
    node.addEventListener("pointerdown", stop);
    return () => node.removeEventListener("pointerdown", stop);
  }, []);
  return (
    <div ref={el} className="pq-handle" aria-label="Drag to reorder" {...dragHandleProps}>
      <IoReorderTwo />
    </div>
  );
};

// A sensor for @hello-pangea/dnd: touching the ≡ handle lifts the row at once, with no press delay.
// Pair it with enableDefaultSensors={false} to let only handles start a drag.
export const handleSensor = api => {
  const onDown = e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const grip = e.target.closest && e.target.closest(".pq-handle");
    const handle = grip && grip.closest("[data-rfd-drag-handle-draggable-id]");
    if (!handle) return;
    const lock = api.tryGetLock(handle.getAttribute("data-rfd-drag-handle-draggable-id"), () => {});
    if (!lock) return;
    e.preventDefault();
    const drag = lock.fluidLift({ x: e.clientX, y: e.clientY });
    const move = ev => ev.pointerId === e.pointerId && drag.move({ x: ev.clientX, y: ev.clientY });
    const end = ev => {
      if (ev.pointerId !== e.pointerId) return;
      stop();
      if (ev.type === "pointercancel") drag.cancel();
      else drag.drop();
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  window.addEventListener("pointerdown", onDown, true);
  return () => window.removeEventListener("pointerdown", onDown, true);
};

export const SENSORS = [handleSensor];

const MOVE = /translate\(\s*(-?[\d.]+)px,\s*(-?[\d.]+)px\s*\)/;

// Locks a dragged row to the Y axis and keeps it inside the list
export const lockToList = (style, listSelector) => {
  const found = style && style.transform && style.transform.match(MOVE);
  if (!found) return style;
  let y = Number(found[2]);
  const list = document.querySelector(listSelector);
  if (list && style.position === "fixed" && typeof style.top === "number" && typeof style.height === "number") {
    const box = list.getBoundingClientRect();
    y = Math.min(Math.max(y, box.top - style.top), box.bottom - style.height - style.top);
  }
  return { ...style, transform: `translate(0px, ${y}px)` };
};

export default DragHandle;
