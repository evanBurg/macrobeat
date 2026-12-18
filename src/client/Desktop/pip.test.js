import { describe, expect, it } from "vitest";
import { pipSupported, sheetParts } from "./pip";

describe("pipSupported", () => {
  const api = { requestWindow: () => {} };
  it("needs the API and a secure context", () => {
    expect(pipSupported({ isSecureContext: true, documentPictureInPicture: api })).toBe(true);
    expect(pipSupported({ isSecureContext: false, documentPictureInPicture: api })).toBe(false);
    expect(pipSupported({ isSecureContext: true })).toBe(false);
  });
});

describe("sheetParts", () => {
  it("reads rules, and falls back to the link when a sheet is locked", () => {
    const open = { cssRules: [{ cssText: "a{}" }, { cssText: "b{}" }] };
    const locked = { href: "https://x/y.css", get cssRules() { throw new Error("no"); } };
    const stray = { get cssRules() { throw new Error("no"); } };
    expect(sheetParts([open, locked, stray])).toEqual([{ css: "a{}\nb{}" }, { href: "https://x/y.css" }]);
  });
});
