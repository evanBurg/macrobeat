import { useEffect, useRef } from "react";
import { useIsPresent } from "motion/react";

// Each open overlay owns one history entry, so the back gesture closes the newest one.
export const createBackStack = history => {
  const session = Date.now().toString(36);
  let count = 0;
  let stack = [];
  let inflight = 0;
  let waiting = [];

  // A history jump finishes later, so anything touching history waits for it
  const run = fn => (inflight ? waiting.push(fn) : fn());
  const settle = () => {
    while (!inflight && waiting.length) waiting.shift()();
  };
  const travel = n => run(() => {
    inflight++;
    history.go(-n);
  });

  // Entries closed out of order stay in history until everything above them closes too
  const trim = () => {
    let n = 0;
    while (stack.length && stack[stack.length - 1].dead) {
      stack.pop();
      n++;
    }
    if (n) travel(n);
    return n;
  };

  if (history.state && history.state.mbBack) history.replaceState(null, "");

  const push = close => {
    const entry = { id: `${session}.${count++}`, close, dead: false, gone: false };
    const top = stack[stack.length - 1];
    const mark = { mbBack: entry.id };
    if (top && top.dead) {
      stack[stack.length - 1] = entry;
      run(() => history.replaceState(mark, ""));
    } else {
      stack.push(entry);
      run(() => history.pushState(mark, ""));
    }
    return () => {
      if (entry.gone || entry.dead) return;
      entry.dead = true;
      queueMicrotask(trim);
    };
  };

  const onPop = event => {
    if (inflight) {
      inflight--;
      settle();
      return;
    }
    const top = stack.pop();
    if (top) {
      top.gone = true;
      if (!top.dead) top.close();
      if (trim()) return;
    }
    const landed = event.state && event.state.mbBack;
    if (landed && !stack.some(entry => entry.id === landed)) travel(1);
  };

  // Esc acts like the back gesture: the newest open overlay closes, if there is one
  const closeTop = () => {
    if (!stack.some(entry => !entry.dead && !entry.gone)) return false;
    run(() => history.back());
    return true;
  };

  return { push, onPop, closeTop };
};

const backStack = typeof window === "undefined" ? null : createBackStack(window.history);
if (backStack) window.addEventListener("popstate", backStack.onPop);

export const closeTopOverlay = () => (backStack ? backStack.closeTop() : false);

export const useBackClose = (onClose, active = true) => {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => (active && backStack ? backStack.push(() => latest.current()) : undefined), [active]);
};

// Mount beside ScrollLock: the back gesture calls onClose while this is mounted and not exiting
export const BackClose = ({ onClose }) => {
  useBackClose(onClose, useIsPresent());
  return null;
};
