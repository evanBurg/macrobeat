import { describe, expect, it, vi } from "vitest";
import { createBackStack } from "./backStack";

// A history that jumps asynchronously like the browser does
const fakeHistory = () => {
  const h = { entries: [{ state: null }], at: 0, pops: [] };
  h.state = null;
  const sync = () => (h.state = h.entries[h.at].state);
  h.pushState = state => {
    h.entries.splice(h.at + 1, Infinity, { state });
    h.at++;
    sync();
  };
  h.replaceState = state => {
    h.entries[h.at] = { state };
    sync();
  };
  h.go = delta => {
    h.at += delta;
    sync();
    queueMicrotask(() => h.pops.forEach(fn => fn({ state: h.state })));
  };
  return h;
};

const setup = () => {
  const history = fakeHistory();
  const stack = createBackStack(history);
  history.pops.push(stack.onPop);
  const back = async () => {
    history.go(-1);
    await tick();
  };
  return { history, stack, back };
};

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

describe("createBackStack", () => {
  it("closes the newest overlay first", async () => {
    const { stack, back } = setup();
    const a = vi.fn();
    const b = vi.fn();
    stack.push(a);
    stack.push(b);
    await back();
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    await back();
    expect(a).toHaveBeenCalledTimes(1);
  });

  it("consumes its entry when closed from the UI and closes nothing else", async () => {
    const { history, stack } = setup();
    const a = vi.fn();
    const release = stack.push(a);
    expect(history.entries.length).toBe(2);
    release();
    await tick();
    expect(history.at).toBe(0);
    expect(a).not.toHaveBeenCalled();
  });

  it("leaves history alone when back already closed it", async () => {
    const { history, stack, back } = setup();
    const release = stack.push(() => {});
    await back();
    release();
    await tick();
    expect(history.at).toBe(0);
  });

  it("keeps an overlay closed out of order until the one above closes", async () => {
    const { history, stack, back } = setup();
    const a = vi.fn();
    const b = vi.fn();
    const releaseA = stack.push(a);
    stack.push(b);
    releaseA();
    await tick();
    expect(history.at).toBe(2);
    await back();
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    expect(history.at).toBe(0);
  });

  it("reuses the entry when one overlay hands over to the next", async () => {
    const { history, stack } = setup();
    const releaseA = stack.push(() => {});
    releaseA();
    const b = vi.fn();
    stack.push(b);
    await tick();
    expect(history.at).toBe(1);
    expect(history.entries.length).toBe(2);
  });

  it("skips leftover entries from before a reload", async () => {
    const history = fakeHistory();
    history.pushState({ mbBack: "old.1" }, "");
    history.pushState({ mbBack: "old.2" }, "");
    const stack = createBackStack(history);
    history.pops.push(stack.onPop);
    expect(history.state).toBe(null);
    history.go(-1);
    await tick();
    expect(history.at).toBe(0);
  });
});

describe("closeTop", () => {
  const fakeHistory = () => ({ state: null, back: vi.fn(), go: vi.fn(), pushState: vi.fn(), replaceState: vi.fn() });

  it("goes back when an overlay is open", () => {
    const history = fakeHistory();
    const stack = createBackStack(history);
    stack.push(() => {});
    expect(stack.closeTop()).toBe(true);
    expect(history.back).toHaveBeenCalledTimes(1);
  });

  it("does nothing with nothing open", () => {
    const history = fakeHistory();
    const stack = createBackStack(history);
    expect(stack.closeTop()).toBe(false);
    expect(history.back).not.toHaveBeenCalled();
  });
});
