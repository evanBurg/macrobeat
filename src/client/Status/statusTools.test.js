import { describe, it, expect } from "vitest";
import { byUser, charLength, clipStatus, isActive, withoutExpired } from "./statusTools";

describe("statuses", () => {
  it("is active until it expires", () => {
    expect(isActive({ expiresAt: 100 }, 99)).toBe(true);
    expect(isActive({ expiresAt: 100 }, 100)).toBe(false);
    expect(isActive(null)).toBe(false);
  });

  it("keys the list by user", () => {
    expect(byUser([{ userId: "a", text: "hi", expiresAt: 5 }])).toEqual({ a: { text: "hi", expiresAt: 5 } });
    expect(byUser(null)).toEqual({});
  });

  it("drops expired ones and keeps the same object when nothing changed", () => {
    const all = { a: { expiresAt: 10 }, b: { expiresAt: 50 } };
    expect(withoutExpired(all, 20)).toEqual({ b: { expiresAt: 50 } });
    expect(withoutExpired(all, 5)).toBe(all);
  });

  it("counts and clips by character, not code unit", () => {
    expect(charLength("a😀b")).toBe(3);
    expect(clipStatus("x".repeat(50))).toHaveLength(40);
    expect([...clipStatus("😀".repeat(50))]).toHaveLength(40);
  });
});
