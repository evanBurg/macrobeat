export const MAX_RETRIES = 3;
export const STALL_MS = 5000;
// Less than this much progress over a stall window means the audio is really stuck
const MIN_PROGRESS_S = 1;

export const retryDelay = attempt => 500 * 2 ** attempt;

// What to do when the audio pauses: nothing if the server asked or the song ended, else play again until we give up
export const onUnexpectedPause = ({ wanted, ended, blocked, retries }) => {
  if (!wanted || ended || blocked) return { action: "none" };
  if (retries >= MAX_RETRIES) return { action: "stalled" };
  return { action: "retry", delay: retryDelay(retries) };
};

// Checked STALL_MS after a waiting/stalled event: a browser can fire "stalled" while it still plays from its buffer
export const isStuck = ({ wanted, paused, ended, startAt, nowAt }) =>
  wanted && !ended && (paused || nowAt - startAt < MIN_PROGRESS_S);
