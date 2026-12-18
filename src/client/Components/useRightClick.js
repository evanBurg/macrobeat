import { useRef } from "react";
import { isMouseMenu, rememberPoint } from "./menuPoint";

// Handlers that run `onMenu` on a mouse right-click and leave touch long-press alone
export const useRightClick = onMenu => {
  const pointer = useRef("");
  return {
    onPointerDown: e => {
      pointer.current = e.pointerType;
    },
    onContextMenu: e => {
      if (!isMouseMenu(e, pointer.current)) return;
      e.preventDefault();
      rememberPoint(e.clientX, e.clientY);
      onMenu(e);
    }
  };
};
