/** Keeps someone listed as online for a while after their last connection drops, so a quick app switch doesn't remove them. */
export const createPresenceGrace = ({ graceMs, onExpire, setTimer = setTimeout, clearTimer = clearTimeout }) => {
  const timers = new Map();

  const cancel = id => {
    if (!timers.has(id)) return false;
    clearTimer(timers.get(id));
    timers.delete(id);
    return true;
  };

  return {
    cancel,
    // Replaces any earlier pending removal for the same person
    schedule: id => {
      cancel(id);
      const timer = setTimer(() => {
        timers.delete(id);
        onExpire(id);
      }, graceMs);
      timer.unref?.();
      timers.set(id, timer);
    },
    pending: id => timers.has(id)
  };
};
