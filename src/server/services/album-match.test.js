import { describe, it, expect } from "vitest";
import { pickAlbum } from "./album-match.js";

const album = (id, title, artist) => ({ id, title, artist });

describe(`pickAlbum`, () => {
  const wanted = { artist: `M83`, album: `Hurry Up, We're Dreaming` };

  it(`picks the closest title by the same artist`, () => {
    const found = pickAlbum([album(1, `Saturdays = Youth`, `M83`), album(2, `Hurry up, We're Dreaming`, `M83`)], wanted);
    expect(found.id).toBe(2);
  });

  it(`prefers the original over a remix or live release`, () => {
    const found = pickAlbum([album(1, `Hurry Up, We're Dreaming (Live)`, `M83`), album(2, `Hurry Up, We're Dreaming`, `M83`)], wanted);
    expect(found.id).toBe(2);
  });

  it(`accepts messy artist tags`, () => {
    expect(pickAlbum([album(1, `Hurry Up, We're Dreaming`, `M83`)], { ...wanted, artist: `M83, Zola Jesus` }).id).toBe(1);
  });

  it(`rejects a different artist or a different title`, () => {
    expect(pickAlbum([album(1, `Hurry Up, We're Dreaming`, `Tribute Band`)], wanted)).toBeNull();
    expect(pickAlbum([album(1, `Junk`, `M83`)], wanted)).toBeNull();
  });

  it(`returns null with nothing to pick from`, () => {
    expect(pickAlbum([], wanted)).toBeNull();
  });
});
