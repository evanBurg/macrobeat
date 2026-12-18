// Events that must go straight to the socket: they run before the server knows who this is, or are plumbing
export const RAW_EVENTS = new Set(["init", "identify", "getupdate", "ping:check", "link:redeem"]);

export const OUTBOX_TIMEOUT_MS = 4000;
export const MAX_ATTEMPTS = 3;
export const GIVE_UP_MESSAGE = "Couldn't reach the party. Check your Wi-Fi";

// A missing answer or an explicit retry means the server may not have seen it; anything else is final
export const needsRetry = (err, result) => !!err || !!(result && result.retry);

export const retryDelay = (random = Math.random) => 300 + Math.floor(random() * 600);

// `send(event, data, meta, timeoutMs, cb)` is the raw emit with an ack; `isReady()` means connected and identified
export const createOutbox = ({
  send,
  isReady,
  makeId,
  onGiveUp,
  setTimer = setTimeout,
  delay = retryDelay,
  timeoutMs = OUTBOX_TIMEOUT_MS,
  maxAttempts = MAX_ATTEMPTS
}) => {
  let waiting = [];
  let timer = null;

  const attempt = item => {
    item.attempts++;
    send(item.event, item.data, { actionId: item.actionId }, timeoutMs, (err, result) => {
      if (!needsRetry(err, result)) return;
      if (item.attempts >= maxAttempts) return onGiveUp(item);
      waiting.push(item);
      flush();
    });
  };

  // Everything waiting goes out in order once ready; retries pause a moment first
  const flush = () => {
    if (timer || !waiting.length || !isReady()) return;
    const run = () => {
      timer = null;
      if (!isReady()) return;
      const batch = waiting;
      waiting = [];
      batch.forEach(attempt);
    };
    if (waiting.some(item => item.attempts > 0)) timer = setTimer(run, delay());
    else run();
  };

  return {
    submit: (event, data) => {
      waiting.push({ event, data, actionId: makeId(), attempts: 0 });
      flush();
    },
    flush,
    pending: () => waiting.length
  };
};

// Replaces socket.emit so every action is acked, queued while offline and retried; returns the outbox
export const installOutbox = ({ socket, makeId, isIdentified, onGiveUp }) => {
  const rawEmit = socket.emit.bind(socket);
  let lastGiveUp = 0;
  const outbox = createOutbox({
    makeId,
    isReady: () => socket.connected && isIdentified(),
    // socket.timeout() sets a flag the very next raw emit consumes
    send: (event, data, meta, timeoutMs, cb) => {
      socket.timeout(timeoutMs);
      rawEmit(event, data, meta, cb);
    },
    // One toast for a burst of failures
    onGiveUp: () => {
      if (Date.now() - lastGiveUp < 5000) return;
      lastGiveUp = Date.now();
      onGiveUp();
    }
  });
  socket.emit = (event, ...args) => (RAW_EVENTS.has(event) ? rawEmit(event, ...args) : (outbox.submit(event, args[0]), socket));
  return outbox;
};

// After a long time in the background the socket may claim to be connected while dead
export const verifySocket = ({ socket, timeoutMs = 1500 }) => {
  if (!socket.connected) return;
  socket.timeout(timeoutMs).emit("ping:check", err => {
    if (err) socket.disconnect().connect();
  });
};

export const LONG_HIDDEN_MS = 10000;
