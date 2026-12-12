import { describe, expect, it } from "vitest";
import { createScrollLock } from "./scrollLock";

const setup = () => {
  const el = { style: { overflow: "" } };
  return { el, lock: createScrollLock(el) };
};

describe("createScrollLock", () => {
  it("hides overflow while locked and restores it after", () => {
    const { el, lock } = setup();
    const unlock = lock();
    expect(el.style.overflow).toBe("hidden");
    unlock();
    expect(el.style.overflow).toBe("");
  });

  it("stays locked until the last nested lock releases", () => {
    const { el, lock } = setup();
    const a = lock();
    const b = lock();
    a();
    expect(el.style.overflow).toBe("hidden");
    b();
    expect(el.style.overflow).toBe("");
  });

  it("ignores a repeated unlock and restores the previous value", () => {
    const { el, lock } = setup();
    el.style.overflow = "scroll";
    const a = lock();
    const b = lock();
    a();
    a();
    expect(el.style.overflow).toBe("hidden");
    b();
    expect(el.style.overflow).toBe("scroll");
  });
});
