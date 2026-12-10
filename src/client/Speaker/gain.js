const MIN_DB = -12;
const MAX_DB = 6;

// Volume (0-100) times the loudness correction, never above full scale so it can't clip
export const speakerGain = (volume, gainDb = 0) => {
  const level = Math.max(0, Math.min(100, Number(volume) || 0)) / 100;
  const db = Number.isFinite(Number(gainDb)) ? Math.max(MIN_DB, Math.min(MAX_DB, Number(gainDb))) : 0;
  return Math.min(1, level * 10 ** (db / 20));
};

// Only iOS and iPadOS browsers ignore audio.volume (iPadOS reports itself as a Mac with touch)
export const needsWebAudioVolume = ({ userAgent = "", platform = "", maxTouchPoints = 0 } = {}) =>
  /iPad|iPhone|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
