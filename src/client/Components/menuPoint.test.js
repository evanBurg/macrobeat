import { describe, expect, it } from "vitest";
import { isMouseMenu, placeMenu, rememberPoint, takePoint } from "./menuPoint";

describe("menu point", () => {
  it("hands the point over once", () => {
    rememberPoint(10, 20, 1000);
    expect(takePoint(1100)).toEqual({ x: 10, y: 20 });
    expect(takePoint(1100)).toBe(null);
  });

  it("forgets stale points", () => {
    rememberPoint(10, 20, 1000);
    expect(takePoint(3000)).toBe(null);
  });
});

describe("placeMenu", () => {
  const view = { width: 200, height: 300, viewW: 1000, viewH: 800 };

  it("opens down and right of the pointer", () => {
    expect(placeMenu({ x: 100, y: 100, ...view })).toEqual({ left: 100, top: 100 });
  });

  it("flips near the right and bottom edges", () => {
    expect(placeMenu({ x: 900, y: 700, ...view })).toEqual({ left: 700, top: 400 });
  });

  it("stays on screen when it fits neither way", () => {
    expect(placeMenu({ x: 100, y: 200, ...view, viewH: 320 })).toEqual({ left: 100, top: 8 });
    expect(placeMenu({ x: 2, y: 2, ...view })).toEqual({ left: 8, top: 8 });
  });
});

describe("isMouseMenu", () => {
  it("reads the event's pointer type, then the last pointer", () => {
    expect(isMouseMenu({ nativeEvent: { pointerType: "mouse" } }, "touch")).toBe(true);
    expect(isMouseMenu({ nativeEvent: { pointerType: "touch" } }, "mouse")).toBe(false);
    expect(isMouseMenu({ nativeEvent: {} }, "mouse")).toBe(true);
    expect(isMouseMenu({ nativeEvent: {} }, "touch")).toBe(false);
  });
});
