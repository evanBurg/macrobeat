import { useEffect, useRef } from "react";

const LONG_PRESS_MS = 450;
const SLOP = 10;

// Pointer handlers that call `onLong` after a press-and-hold. `wasLong()` tells a click handler to ignore the release that follows.
export const useLongPress = onLong => {
  const g = useRef({ timer: null, x: 0, y: 0, pressed: false });
  const cancel = () => {
    clearTimeout(g.current.timer);
    g.current.timer = null;
  };
  useEffect(() => cancel, []);

  return {
    handlers: {
      onPointerDown: e => {
        g.current.pressed = false;
        cancel();
        if (!onLong || (e.pointerType === "mouse" && e.button !== 0)) return;
        g.current.x = e.clientX;
        g.current.y = e.clientY;
        g.current.timer = setTimeout(() => {
          g.current.timer = null;
          g.current.pressed = true;
          navigator.vibrate?.(10);
          onLong();
        }, LONG_PRESS_MS);
      },
      onPointerMove: e => {
        if (g.current.timer && Math.hypot(e.clientX - g.current.x, e.clientY - g.current.y) > SLOP) cancel();
      },
      onPointerUp: cancel,
      onPointerCancel: cancel
    },
    wasLong: () => {
      const was = g.current.pressed;
      g.current.pressed = false;
      return was;
    }
  };
};
