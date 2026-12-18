export const PIP_SIZE = { width: 340, height: 120 };

// Document Picture-in-Picture is Chrome only and needs a secure origin
export const pipSupported = (win = window) => !!win && win.isSecureContext !== false && !!win.documentPictureInPicture && typeof win.documentPictureInPicture.requestWindow === "function";

// Cross-origin sheets can't be read, so those fall back to a link
export const sheetParts = sheets =>
  Array.from(sheets).flatMap(sheet => {
    try {
      return [{ css: Array.from(sheet.cssRules).map(rule => rule.cssText).join("\n") }];
    } catch {
      return sheet.href ? [{ href: sheet.href }] : [];
    }
  });

export const copyStyles = (from, to) => {
  sheetParts(from.styleSheets).forEach(part => {
    if (part.href) {
      const link = to.createElement("link");
      link.rel = "stylesheet";
      link.href = part.href;
      to.head.appendChild(link);
    } else {
      const style = to.createElement("style");
      style.textContent = part.css;
      to.head.appendChild(style);
    }
  });
  to.documentElement.style.cssText = from.documentElement.style.cssText;
};

// The accent follows the art through inline variables, so keep the popup in step
export const followTheme = (from, to) => {
  const observer = new MutationObserver(() => (to.documentElement.style.cssText = from.documentElement.style.cssText));
  observer.observe(from.documentElement, { attributes: true, attributeFilter: ["style"] });
  return () => observer.disconnect();
};
