import { describe, expect, it } from "vitest";
import { chatVisible, isWide, progressPct, readWide, widen } from "./layout";

describe("isWide", () => {
  it("switches at 1200px", () => {
    expect(isWide(1199)).toBe(false);
    expect(isWide(1200)).toBe(true);
    expect(isWide(375)).toBe(false);
  });
});

describe("readWide", () => {
  it("uses matchMedia when it exists", () => {
    expect(readWide({ matchMedia: () => ({ matches: true }), innerWidth: 300 })).toBe(true);
  });
  it("falls back to the width", () => {
    expect(readWide({ innerWidth: 1500 })).toBe(true);
    expect(readWide({ innerWidth: 900 })).toBe(false);
  });
});

describe("chatVisible", () => {
  it("looks at the panel when wide and the tab otherwise", () => {
    expect(chatVisible({ wide: true, tab: 0, panelTab: "chat", chatTab: 3 })).toBe(true);
    expect(chatVisible({ wide: true, tab: 3, panelTab: "queue", chatTab: 3 })).toBe(false);
    expect(chatVisible({ wide: false, tab: 3, panelTab: "queue", chatTab: 3 })).toBe(true);
  });
});

describe("widen", () => {
  it("moves the chat page into the panel", () => {
    expect(widen({ tab: 3, chatTab: 3 })).toEqual({ tab: 0, panelTab: "chat" });
    expect(widen({ tab: 1, chatTab: 3 })).toBe(null);
  });
});

describe("progressPct", () => {
  it("clamps and handles no duration", () => {
    expect(progressPct(30, 120)).toBe(25);
    expect(progressPct(500, 120)).toBe(100);
    expect(progressPct(5, 0)).toBe(0);
  });
});
