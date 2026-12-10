import { describe, it, expect } from "vitest";
import { isHttpUrl } from "./util.js";

describe(`isHttpUrl`, () => {
  it(`accepts http and https URLs`, () => {
    expect(isHttpUrl(`https://example.com/a.mp3`)).toBe(true);
    expect(isHttpUrl(`http://192.168.1.5:8000/stream`)).toBe(true);
  });

  it(`rejects local files, other schemes and junk`, () => {
    for (const bad of [`file:///etc/passwd`, `C:\\Windows\\win.ini`, `/etc/passwd`, `ftp://example.com/a`, `javascript:alert(1)`, `--exec=calc`, ``, undefined, 42]) {
      expect(isHttpUrl(bad)).toBe(false);
    }
  });
});
