// Keeps the screen on while the party screen is open; returns a release function
export const keepAwake = () => {
  let lock = null;
  let stopped = false;

  const acquire = async () => {
    if (stopped || lock || !navigator.wakeLock || document.visibilityState !== "visible") return;
    try {
      lock = await navigator.wakeLock.request("screen");
      lock.addEventListener("release", () => {
        lock = null;
      });
    } catch (err) {
      lock = null;
    }
  };

  document.addEventListener("visibilitychange", acquire);
  acquire();

  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", acquire);
    if (lock) lock.release().catch(() => {});
  };
};
