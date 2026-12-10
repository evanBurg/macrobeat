// Phones put the keyboard over the page; make sure a focused text field ends up above it.
const FIELDS = "input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), textarea, [contenteditable=true]";
const SETTLE_MS = 300;
const MARGIN = 16;

export const isHidden = (rect, viewTop, viewHeight, margin = MARGIN) =>
  rect.top < viewTop + margin || rect.bottom > viewTop + viewHeight - margin;

const reveal = el => {
  if (!el.isConnected || document.activeElement !== el) return;
  const view = window.visualViewport;
  const viewTop = view ? view.offsetTop : 0;
  const viewHeight = view ? view.height : window.innerHeight;
  if (isHidden(el.getBoundingClientRect(), viewTop, viewHeight)) el.scrollIntoView({ block: "center", behavior: "smooth" });
};

const keepFocusVisible = () => {
  let pending = null;
  const later = el => {
    clearTimeout(pending);
    pending = setTimeout(() => reveal(el), SETTLE_MS);
  };
  document.addEventListener("focusin", e => {
    if (e.target instanceof Element && e.target.matches(FIELDS)) later(e.target);
  });
  // The keyboard can finish opening after focus, so check again when the visible area shrinks
  window.visualViewport?.addEventListener("resize", () => {
    const el = document.activeElement;
    if (el instanceof Element && el.matches(FIELDS)) later(el);
  });
};

export default keepFocusVisible;
