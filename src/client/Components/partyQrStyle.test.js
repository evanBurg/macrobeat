import { describe, it, expect } from "vitest";
import QRCodeStyling from "qr-code-styling";
import { JSDOM } from "jsdom";
import * as canvas from "@napi-rs/canvas";
import jsQR from "jsqr";
import { contrast } from "./accent";
import { VARIANTS, LOGO_SIZE, qrOptions, legible, partner, parseRgb } from "./partyQrStyle";

const SHORT = "http://192.168.1.42:5000/";
const LONG = "https://macrobeat.example.com:8443/join?party=friday-night";
// Default blue, a very light and a very dark accent, a pure white and black, and loud ones
const ACCENTS = { blue: [124, 156, 255], pale: [255, 247, 170], white: [255, 255, 255], navy: [8, 12, 40], black: [0, 0, 0], yellow: [255, 214, 10], red: [255, 69, 58] };
// Phone, TV card and TV fullscreen sizes at 1080p
const SIZES = [260, 384, 422, 576, 653];

const decode = async (variant, url, accent, size) => {
  const qr = new QRCodeStyling({ jsdom: JSDOM, nodeCanvas: canvas, ...qrOptions(variant, { data: url, size, accent }) });
  const image = await canvas.loadImage(await qr.getRawData("png"));
  const surface = canvas.createCanvas(image.width, image.height);
  const ctx = surface.getContext("2d");
  ctx.drawImage(image, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, image.width, image.height);
  // The glass variant has light modules on a dark panel, so scanners must try both polarities
  return jsQR(data, width, height, { inversionAttempts: "attemptBoth" })?.data;
};

describe("party QR scannability", () => {
  VARIANTS.forEach(variant => {
    it(`${variant} decodes to the join URL for every accent, size and URL`, async () => {
      const failures = [];
      const cases = [
        ...Object.keys(ACCENTS).flatMap(name => SIZES.map(size => [SHORT, name, size])),
        ...["blue", "pale", "navy"].map(name => [LONG, name, 422])
      ];
      for (const [url, name, size] of cases) {
        const text = await decode(variant, url, ACCENTS[name], size);
        if (text !== url) failures.push(`${name} ${size}px ${url} -> ${text}`);
      }
      expect(failures).toEqual([]);
    }, 120000);
  });
});

describe("party QR options", () => {
  it("uses error correction H and a small logo", () => {
    VARIANTS.forEach(variant => {
      const options = qrOptions(variant, { data: SHORT, size: 400, accent: ACCENTS.blue });
      expect(options.qrOptions.errorCorrectionLevel).toBe("H");
      expect(options.image).toMatch(/^data:image\/svg\+xml/);
      expect(options.imageOptions.imageSize).toBe(LOGO_SIZE);
      expect(LOGO_SIZE).toBeLessThanOrEqual(0.22);
    });
  });

  it("keeps module colours readable against the background for any accent", () => {
    const light = [247, 248, 252];
    const dark = [18, 20, 29];
    Object.values(ACCENTS).forEach(accent => {
      expect(contrast(legible(accent, light, -1), light)).toBeGreaterThanOrEqual(7);
      expect(contrast(legible(accent, dark, 1), dark)).toBeGreaterThanOrEqual(7);
      expect(contrast(legible(partner(accent), light, -1), light)).toBeGreaterThanOrEqual(7);
    });
  });

  it("falls back to the default accent for junk", () => {
    expect(parseRgb("12, 34, 56")).toEqual([12, 34, 56]);
    expect(parseRgb("")).toEqual([124, 156, 255]);
  });
});
