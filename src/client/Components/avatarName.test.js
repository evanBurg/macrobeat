import { describe, it, expect } from "vitest";
import { avatarUrl, initialsOf, hueOf } from "./avatarName";

describe("avatarUrl", () => {
  it("includes the version when there is one", () => {
    expect(avatarUrl("abc", 3)).toBe("/api/user/abc/avatar?v=3");
    expect(avatarUrl("abc")).toBe("/api/user/abc/avatar");
  });

  it("is null without an id", () => {
    expect(avatarUrl(undefined, 1)).toBeNull();
  });
});

describe("initialsOf", () => {
  it("uses the first letters of the first and last word", () => {
    expect(initialsOf("ada lovelace byron")).toBe("AB");
  });

  it("uses two letters of a single word", () => {
    expect(initialsOf("kev")).toBe("KE");
  });

  it("falls back to a question mark", () => {
    expect(initialsOf("  ")).toBe("?");
    expect(initialsOf(undefined)).toBe("?");
  });
});

describe("hueOf", () => {
  it("is stable and within the colour wheel", () => {
    expect(hueOf("Kev")).toBe(hueOf("Kev"));
    expect(hueOf("Kev")).toBeGreaterThanOrEqual(0);
    expect(hueOf("Kev")).toBeLessThan(360);
  });
});
