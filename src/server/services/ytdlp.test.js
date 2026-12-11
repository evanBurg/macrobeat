import { describe, it, expect } from "vitest";
import { cookieArgs } from "./ytdlp.js";

describe(`cookieArgs`, () => {
  it(`passes nothing by default`, () => {
    expect(cookieArgs({})).toEqual([]);
  });

  it(`uses a cookies file, or a browser's cookies, preferring the file`, () => {
    expect(cookieArgs({ YTDLP_COOKIES: `c.txt` })).toEqual([`--cookies`, `c.txt`]);
    expect(cookieArgs({ YTDLP_COOKIES_FROM_BROWSER: `firefox` })).toEqual([`--cookies-from-browser`, `firefox`]);
    expect(cookieArgs({ YTDLP_COOKIES: `c.txt`, YTDLP_COOKIES_FROM_BROWSER: `firefox` })).toEqual([`--cookies`, `c.txt`]);
  });
});
