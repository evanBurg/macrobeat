import { describe, it, expect } from "vitest";
import { decodeDataUrl, AVATAR_MAX_BYTES } from "./avatar.js";

const png = Buffer.from(`89504e470d0a1a0a`, `hex`);
const url = (mime, buf) => `data:${mime};base64,${buf.toString(`base64`)}`;

describe(`decodeDataUrl`, () => {
  it(`decodes a png data url`, () => {
    const result = decodeDataUrl(url(`image/png`, png));
    expect(result.mime).toBe(`image/png`);
    expect(result.data.equals(png)).toBe(true);
  });

  it(`accepts jpeg, webp and gif`, () => {
    [`image/jpeg`, `image/webp`, `image/gif`].forEach(mime => expect(decodeDataUrl(url(mime, png)).mime).toBe(mime));
  });

  it(`rejects other mime types`, () => {
    expect(decodeDataUrl(url(`image/svg+xml`, png))).toBeNull();
    expect(decodeDataUrl(url(`text/html`, png))).toBeNull();
  });

  it(`rejects malformed input`, () => {
    expect(decodeDataUrl(undefined)).toBeNull();
    expect(decodeDataUrl(`https://example.com/a.png`)).toBeNull();
    expect(decodeDataUrl(`data:image/png;base64,`)).toBeNull();
    expect(decodeDataUrl(`data:image/png;base64,@@@`)).toBeNull();
  });

  it(`rejects images over the size cap`, () => {
    expect(decodeDataUrl(url(`image/png`, Buffer.alloc(AVATAR_MAX_BYTES + 1)))).toBeNull();
    expect(decodeDataUrl(url(`image/png`, Buffer.alloc(AVATAR_MAX_BYTES)))).not.toBeNull();
  });
});
