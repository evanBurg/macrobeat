import React, { useRef } from "react";
import { motion, useMotionValue, useTransform } from "motion/react";
import { isMouseMenu, rememberPoint } from "./menuPoint";
import "./swipe.css";

const TRIGGER = 80;
const REACH = 150;
const LONG_PRESS_MS = 450;
const SLOP = 10;

const buzz = () => navigator.vibrate?.(10);

const Reveal = ({ action, side, x }) => {
  const shown = useTransform(x, v => (side === "right" ? v > 4 : v < -4) ? 1 : 0);
  const pop = useTransform(x, v => {
    const progress = Math.min(1, Math.abs(v) / TRIGGER);
    return 0.6 + 0.5 * progress;
  });
  const Icon = action.icon;
  return (
    <motion.div className={`sw-reveal sw-reveal-${side}`} style={{ opacity: shown, background: action.color, color: action.text }} aria-hidden="true">
      <motion.span className="sw-reveal-icon" style={{ scale: pop }}>
        <Icon />
        <span>{action.label}</span>
      </motion.span>
    </motion.div>
  );
};

// A row you can swipe right (`right`) or left (`left`) with a colored reveal, tap, or long-press.
// The horizontal axis locks after ~10px so vertical scrolling keeps working. Right-click runs `onMenu`, else the tap or long-press.
const SwipeRow = ({ left, right, onTap, onLongPress, onMenu, className = "", children }) => {
  const x = useMotionValue(0);
  const gesture = useRef({ dragged: false, pressed: false, timer: null, startX: 0, startY: 0, armed: false, pointer: "" });

  const clear = () => {
    clearTimeout(gesture.current.timer);
    gesture.current.timer = null;
  };

  const onPointerDown = e => {
    const g = gesture.current;
    g.dragged = false;
    g.pressed = false;
    g.armed = false;
    g.pointer = e.pointerType;
    if (!onLongPress || (e.pointerType === "mouse" && e.button !== 0)) return;
    g.startX = e.clientX;
    g.startY = e.clientY;
    clear();
    g.timer = setTimeout(() => {
      g.timer = null;
      g.pressed = true;
      buzz();
      onLongPress();
    }, LONG_PRESS_MS);
  };

  const onPointerMove = e => {
    const g = gesture.current;
    if (g.timer && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > SLOP) clear();
  };

  const arm = () => {
    const g = gesture.current;
    const past = (right && x.get() > TRIGGER) || (left && x.get() < -TRIGGER);
    if (past && !g.armed) buzz();
    g.armed = past;
  };

  const onDragEnd = (e, info) => {
    const dx = info.offset.x;
    if (right && dx > TRIGGER) right.onTrigger();
    else if (left && dx < -TRIGGER) left.onTrigger();
  };

  const onContextMenu = e => {
    const menu = onMenu || onTap || onLongPress;
    if (!isMouseMenu(e, gesture.current.pointer)) return e.preventDefault();
    if (!menu) return;
    e.preventDefault();
    clear();
    rememberPoint(e.clientX, e.clientY);
    menu(e);
  };

  const onClick = e => {
    const g = gesture.current;
    if (g.dragged || g.pressed) {
      g.dragged = g.pressed = false;
      return e.stopPropagation();
    }
    onTap?.(e);
  };

  return (
    <div className={`sw ${className}`}>
      {right && <Reveal action={right} side="right" x={x} />}
      {left && <Reveal action={left} side="left" x={x} />}
      <motion.div
        className="sw-front"
        style={{ x }}
        drag={right || left ? "x" : false}
        dragDirectionLock
        dragConstraints={{ left: left ? -REACH : 0, right: right ? REACH : 0 }}
        dragElastic={0.12}
        dragMomentum={false}
        dragSnapToOrigin
        onDragStart={() => {
          gesture.current.dragged = true;
          clear();
        }}
        onDrag={arm}
        onDragEnd={onDragEnd}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={clear}
        onPointerCancel={clear}
        onContextMenu={onContextMenu}
        onClick={onClick}
      >
        {children}
      </motion.div>
    </div>
  );
};

export default SwipeRow;
