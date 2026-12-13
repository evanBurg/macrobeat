import { describe, it, expect } from "vitest";
import { installTip } from "./install";

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36";

describe("installTip", () => {
  it("points Android at the Chrome menu", () => {
    expect(installTip(ANDROID)).toMatch(/Chrome menu/);
  });

  it("points iPhones and iPads at Share", () => {
    expect(installTip(IPHONE)).toMatch(/Share/);
    expect(installTip(IPAD, 5)).toMatch(/Share/);
  });

  it("says nothing on desktops", () => {
    expect(installTip(DESKTOP)).toBeNull();
    expect(installTip(IPAD, 0)).toBeNull();
  });
});
