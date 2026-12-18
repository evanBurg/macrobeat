import { describe, it, expect } from "vitest";
import { createOutbox, needsRetry, retryDelay, RAW_EVENTS } from "./outbox";

const setup = (options = {}) => {
  const state = { ready: true, calls: [], timers: [], gaveUp: [] };
  let n = 0;
  const outbox = createOutbox({
    send: (event, data, meta, ms, cb) => state.calls.push({ event, data, meta, cb }),
    isReady: () => state.ready,
    makeId: () => `id${++n}`,
    onGiveUp: item => state.gaveUp.push(item.event),
    setTimer: fn => state.timers.push(fn),
    delay: () => 500,
    ...options
  });
  return { outbox, state };
};

describe("needsRetry", () => {
  it("retries on timeout or a retry request only", () => {
    expect(needsRetry(new Error("timeout"))).toBe(true);
    expect(needsRetry(null, { ok: false, retry: true })).toBe(true);
    expect(needsRetry(null, { ok: true })).toBe(false);
    expect(needsRetry(null, { ok: false })).toBe(false);
    expect(needsRetry(null, undefined)).toBe(false);
  });
});

describe("retryDelay", () => {
  it("stays between 300 and 900ms", () => {
    expect(retryDelay(() => 0)).toBe(300);
    expect(retryDelay(() => 0.999)).toBeLessThan(900);
  });
});

describe("raw events", () => {
  it("keeps connection plumbing out of the outbox", () => {
    expect([...RAW_EVENTS].sort()).toEqual(["getupdate", "identify", "init", "link:redeem", "ping:check"]);
  });
});

describe("createOutbox", () => {
  it("sends right away when ready, with an action id", () => {
    const { outbox, state } = setup();
    outbox.submit("queue", { ID: "a" });
    expect(state.calls).toHaveLength(1);
    expect(state.calls[0]).toMatchObject({ event: "queue", data: { ID: "a" }, meta: { actionId: "id1" } });
  });

  it("holds actions in order until ready", () => {
    const { outbox, state } = setup();
    state.ready = false;
    outbox.submit("a");
    outbox.submit("b");
    expect(state.calls).toHaveLength(0);
    state.ready = true;
    outbox.flush();
    expect(state.calls.map(c => c.event)).toEqual(["a", "b"]);
  });

  it("retries the same action id after a pause, then stops", () => {
    const { outbox, state } = setup();
    outbox.submit("react");
    state.calls[0].cb(new Error("timeout"));
    expect(state.calls).toHaveLength(1);
    state.timers.shift()();
    expect(state.calls[1].meta.actionId).toBe("id1");
    state.calls[1].cb(null, { ok: false, retry: true });
    state.timers.shift()();
    state.calls[2].cb(new Error("timeout"));
    expect(state.gaveUp).toEqual(["react"]);
    expect(outbox.pending()).toBe(0);
  });

  it("does not give up on an action that later succeeds", () => {
    const { outbox, state } = setup();
    outbox.submit("react");
    state.calls[0].cb(null, { ok: false, retry: true });
    state.timers.shift()();
    state.calls[1].cb(null, { ok: true });
    expect(state.gaveUp).toEqual([]);
    expect(outbox.pending()).toBe(0);
  });

  it("waits for readiness before a retry", () => {
    const { outbox, state } = setup();
    outbox.submit("x");
    state.calls[0].cb(new Error("timeout"));
    state.ready = false;
    state.timers.shift()();
    expect(state.calls).toHaveLength(1);
    state.ready = true;
    outbox.flush();
    state.timers.shift()();
    expect(state.calls).toHaveLength(2);
  });

  it("does not retry a final refusal", () => {
    const { outbox, state } = setup();
    outbox.submit("x");
    state.calls[0].cb(null, { ok: false });
    expect(outbox.pending()).toBe(0);
    expect(state.gaveUp).toEqual([]);
  });
});
