import { describe, it, expect } from "vitest";
import { squareCrop, checkFile, dataUrlBytes, ATTEMPTS, MAX_ORIGINAL } from "./imageResize";

describe("squareCrop", () => {
  it("centres a landscape photo and scales it down to 256", () => {
    expect(squareCrop(4000, 3000)).toEqual({ sx: 500, sy: 0, side: 3000, size: 256 });
  });

  it("centres a portrait photo", () => {
    expect(squareCrop(1000, 1600)).toEqual({ sx: 0, sy: 300, side: 1000, size: 256 });
  });

  it("never scales a small image up", () => {
    expect(squareCrop(120, 100)).toEqual({ sx: 10, sy: 0, side: 100, size: 100 });
  });

  it("honours a smaller target", () => {
    expect(squareCrop(6000, 4000, 192).size).toBe(192);
  });
});

describe("checkFile", () => {
  it("accepts a normal image", () => {
    expect(checkFile({ type: "image/jpeg", size: 3e6 })).toBeNull();
  });

  it("rejects non-images", () => {
    expect(checkFile({ type: "application/pdf", size: 10 })).toMatch(/isn't an image/);
    expect(checkFile({ type: "", size: 10 })).toMatch(/isn't an image/);
  });

  it("rejects originals over 25 MB", () => {
    expect(checkFile({ type: "image/png", size: MAX_ORIGINAL + 1 })).toMatch(/25 MB/);
  });
});

describe("dataUrlBytes", () => {
  it("estimates the decoded size", () => {
    expect(dataUrlBytes("data:image/webp;base64," + "A".repeat(400))).toBe(300);
  });
});

describe("encode ladder", () => {
  it("only ever gets smaller", () => {
    for (let i = 1; i < ATTEMPTS.length; i++) {
      expect(ATTEMPTS[i].max).toBeLessThanOrEqual(ATTEMPTS[i - 1].max);
      expect(ATTEMPTS[i].quality).toBeLessThanOrEqual(ATTEMPTS[i - 1].quality);
    }
  });
});
