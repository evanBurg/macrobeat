import { describe, it, expect } from "vitest";
import { matchScore, rankByMatch, normalize } from "./song-match.js";

const song = (title, artist, album) => ({ id: title, title, artist, album });

describe(`normalize`, () => {
  it(`drops case, accents and punctuation`, () => {
    expect(normalize(`Beyoncé - Halo!`)).toBe(`beyonce halo`);
  });
});

describe(`matchScore`, () => {
  it(`scores an exact title highest`, () => {
    expect(matchScore(`taxi`, song(`Taxi`, `Charli xcx`, `XCX World`))).toBeGreaterThan(matchScore(`taxi`, song(`Taxi Driver Blues`, `Someone`, `Roads`)));
  });

  it(`matches on artist and album too`, () => {
    expect(matchScore(`charli xcx`, song(`Bounce`, `Charli xcx`, `XCX World`))).toBeGreaterThan(0.8);
    expect(matchScore(`xcx world`, song(`Bounce`, `Charli xcx`, `XCX World`))).toBeGreaterThan(0.8);
  });

  it(`puts the artist's own songs above features`, () => {
    expect(matchScore(`charli xcx`, song(`Boys`, `Charli xcx`, `Boys`))).toBeGreaterThan(matchScore(`charli xcx`, song(`Fancy (feat. Charli XCX)`, `Iggy Azalea`, `Reclassified`)));
  });

  it(`rewards typed words spread across fields`, () => {
    expect(matchScore(`taxi charli`, song(`Taxi`, `Charli xcx`, `XCX World`))).toBeGreaterThan(matchScore(`taxi charli`, song(`Taxi`, `Other`, `Else`)));
  });

  it(`is zero for an empty query`, () => {
    expect(matchScore(``, song(`Taxi`, `Charli xcx`, `XCX World`))).toBe(0);
  });
});

describe(`rankByMatch`, () => {
  it(`puts the best match first and keeps ties in order`, () => {
    const tracks = [song(`Waterfall`, `Charli xcx`, `XCX World`), song(`Taxi`, `Charli xcx`, `XCX World`), song(`Bounce`, `Charli xcx`, `XCX World`)];
    expect(rankByMatch(`taxi`, tracks).map(t => t.title)).toEqual([`Taxi`, `Waterfall`, `Bounce`]);
    expect(rankByMatch(`charli xcx`, tracks).map(t => t.title)).toEqual([`Waterfall`, `Taxi`, `Bounce`]);
  });
});
