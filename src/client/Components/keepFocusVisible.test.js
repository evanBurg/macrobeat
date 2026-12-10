import { describe, it, expect } from "vitest";
import { isHidden } from "./keepFocusVisible";

describe("isHidden", () => {
  const rect = (top, height = 48) => ({ top, bottom: top + height });

  it("is false for a field comfortably inside the visible area", () => {
    expect(isHidden(rect(300), 0, 500)).toBe(false);
  });

  it("is true when the keyboard shrinks the view over the field", () => {
    expect(isHidden(rect(480), 0, 420)).toBe(true);
  });

  it("is true for a field above the visible area", () => {
    expect(isHidden(rect(40), 100, 400)).toBe(true);
  });

  it("keeps a margin from the edges", () => {
    expect(isHidden(rect(360), 0, 420)).toBe(true);
  });
});
