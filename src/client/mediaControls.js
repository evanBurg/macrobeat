// Each person decides on their own device whether the page shows up in the phone's media controls
const KEY = "macrobeat:mediaControls";

export const mediaControlsSupported = () => typeof navigator !== "undefined" && "mediaSession" in navigator && typeof window.MediaMetadata === "function";

export const loadMediaControls = () => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};

export const saveMediaControls = on => {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Private mode can refuse storage; the choice then lasts until the page closes
  }
};
