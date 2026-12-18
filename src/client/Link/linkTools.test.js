import { describe, it, expect } from "vitest";
import { linkCodeFromPath, cleanCode, linkUrl, secondsLeft, clock, spaced } from "./linkTools";

describe("linkTools", () => {
  it("reads the code from a /link path", () => {
    expect(linkCodeFromPath("/link/ABC234")).toBe("ABC234");
    expect(linkCodeFromPath("/link/ABC234/")).toBe("ABC234");
    expect(linkCodeFromPath("/")).toBeUndefined();
    expect(linkCodeFromPath("/link")).toBeUndefined();
  });

  it("cleans typed codes", () => {
    expect(cleanCode("abc-234 x")).toBe("ABC234");
    expect(cleanCode(undefined)).toBe("");
  });

  it("builds the QR url without doubling slashes", () => {
    expect(linkUrl("http://192.168.1.9:5000/", "ABC234")).toBe("http://192.168.1.9:5000/link/ABC234");
    expect(linkUrl("http://x.local", "ABC234")).toBe("http://x.local/link/ABC234");
  });

  it("counts down and formats", () => {
    expect(secondsLeft(10500, 10000)).toBe(1);
    expect(secondsLeft(9000, 10000)).toBe(0);
    expect(clock(299)).toBe("4:59");
    expect(clock(5)).toBe("0:05");
    expect(spaced("ABC234")).toBe("ABC 234");
  });
});
