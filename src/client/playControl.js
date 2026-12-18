// Guests only get play and pause when a host turns it on
export const canPause = (isHost, settings) => !!isHost || !!(settings && settings.guestsCanPause);

export const playPauseEvent = playing => (playing ? "pause" : "play");
