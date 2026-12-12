import { useEffect, useState } from "react";

// Server position plus the time since it arrived, so progress moves between heartbeats
export const usePosition = ({ positionMs, receivedAt, ticking, duration }) => {
  const read = () => {
    const ms = positionMs + (ticking ? performance.now() - receivedAt : 0);
    return duration > 0 ? Math.min(ms / 1000, duration) : ms / 1000;
  };
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setTick(n => n + 1), 250);
    return () => clearInterval(timer);
  }, [ticking]);

  return read();
};
