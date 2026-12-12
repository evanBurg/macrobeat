// Ref-counted so nested overlays keep the page locked until the last one closes
export const createScrollLock = el => {
  let count = 0;
  let saved = "";
  return () => {
    if (count++ === 0) {
      saved = el.style.overflow;
      el.style.overflow = "hidden";
    }
    let done = false;
    return () => {
      if (done) return;
      done = true;
      if (--count === 0) el.style.overflow = saved;
    };
  };
};

const page = typeof document === "undefined" ? { style: {} } : document.documentElement;

export const lockScroll = createScrollLock(page);
