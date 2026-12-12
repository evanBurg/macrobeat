// Keyboard keys mapped to the names the Android TV shell sends to window.macrobeatTv.onKey
const KEYS = {
  " ": "MEDIA_PLAY_PAUSE",
  MediaPlayPause: "MEDIA_PLAY_PAUSE",
  MediaTrackNext: "MEDIA_NEXT",
  MediaTrackPrevious: "MEDIA_PREVIOUS",
  ArrowUp: "DPAD_UP",
  ArrowDown: "DPAD_DOWN",
  ArrowLeft: "DPAD_LEFT",
  ArrowRight: "DPAD_RIGHT",
  Enter: "DPAD_CENTER"
};

export const remoteKeyName = key => KEYS[key] || null;

export const FOCUS_BACK = ["DPAD_UP", "DPAD_LEFT"];
export const FOCUS_FORWARD = ["DPAD_DOWN", "DPAD_RIGHT"];
