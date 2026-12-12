import { describe, it, expect } from "vitest";
import { parseTitle, cleanChannel } from "./title-parser.js";

const cases = [
  [`Daft Punk - One More Time (Official Video)`, null, { artist: `Daft Punk`, title: `One More Time`, featured: null }],
  [`M83 - Midnight City (Official Video)`, `M83VEVO`, { artist: `M83`, title: `Midnight City`, featured: null }],
  [`Rick Astley - Never Gonna Give You Up (Official Music Video)`, `Rick Astley`, { artist: `Rick Astley`, title: `Never Gonna Give You Up`, featured: null }],
  [`Coldplay - Yellow [Official Audio]`, null, { artist: `Coldplay`, title: `Yellow`, featured: null }],
  [`Radiohead - Creep (Lyrics)`, null, { artist: `Radiohead`, title: `Creep`, featured: null }],
  [`The Weeknd - Blinding Lights (Official Lyric Video) HD`, null, { artist: `The Weeknd`, title: `Blinding Lights`, featured: null }],
  [`Calvin Harris - This Is What You Came For (Official Video) ft. Rihanna`, null, { artist: `Calvin Harris`, title: `This Is What You Came For`, featured: `Rihanna` }],
  [`Mark Ronson - Uptown Funk (feat. Bruno Mars) [Official Video]`, null, { artist: `Mark Ronson`, title: `Uptown Funk`, featured: `Bruno Mars` }],
  [`Clean Bandit - Rather Be (feat. Jess Glynne)`, null, { artist: `Clean Bandit`, title: `Rather Be`, featured: `Jess Glynne` }],
  [`Despacito | Luis Fonsi`, `Luis Fonsi`, { artist: `Luis Fonsi`, title: `Despacito`, featured: null }],
  [`Artist - Song Title | Some Channel`, null, { artist: `Artist`, title: `Song Title`, featured: null }],
  [`Smells Like Teen Spirit`, `Nirvana - Topic`, { artist: `Nirvana`, title: `Smells Like Teen Spirit`, featured: null }],
  [`Gorillaz - Feel Good Inc. (Official Video)`, `Gorillaz`, { artist: `Gorillaz`, title: `Feel Good Inc.`, featured: null }],
  [`Queen – Bohemian Rhapsody (Remastered 2011)`, null, { artist: `Queen`, title: `Bohemian Rhapsody`, featured: null }],
  [`a-ha - Take On Me (Official Video) [Remastered in 4K]`, null, { artist: `a-ha`, title: `Take On Me`, featured: null }],
  [`Tame Impala - The Less I Know The Better (Official Video)`, null, { artist: `Tame Impala`, title: `The Less I Know The Better`, featured: null }],
  [`Kendrick Lamar - HUMBLE. - Official Video`, null, { artist: `Kendrick Lamar`, title: `HUMBLE.`, featured: null }],
  [`ODESZA - Say My Name (feat. Zyra) (Official Audio)`, null, { artist: `ODESZA`, title: `Say My Name`, featured: `Zyra` }],
  [`Pink Floyd  -  Time (Live)`, null, { artist: `Pink Floyd`, title: `Time (Live)`, featured: null }],
  [`Jamiroquai "Virtual Insanity"`, null, { artist: `Jamiroquai`, title: `Virtual Insanity`, featured: null }],
  [`Lofi beats to relax to`, `Chillhop Music`, { artist: `Chillhop`, title: `Lofi beats to relax to`, featured: null }],
  [`Untitled video`, null, { artist: null, title: `Untitled video`, featured: null }]
];

describe(`parseTitle`, () => {
  it.each(cases)(`%s`, (raw, channel, expected) => {
    expect(parseTitle(raw, channel)).toEqual(expected);
  });

  it(`handles missing input`, () => {
    expect(parseTitle(undefined)).toEqual({ artist: null, title: ``, featured: null });
  });
});

describe(`cleanChannel`, () => {
  it(`drops Topic, VEVO and Official suffixes`, () => {
    expect(cleanChannel(`Nirvana - Topic`)).toBe(`Nirvana`);
    expect(cleanChannel(`M83VEVO`)).toBe(`M83`);
    expect(cleanChannel(`Daft Punk Official`)).toBe(`Daft Punk`);
    expect(cleanChannel(``)).toBeNull();
  });
});
