import { describe, it, expect } from "vitest";
import * as Song from "./song.js";

const song = { id: `yt1`, source: `youtube`, title: `Song`, artist: `Artist`, album: `Unknown`, image: `http://client`, lengthS: 200 };

describe(`Song.save`, () => {
  it(`keeps enriched art when the song is added again`, () => {
    Song.save(song);
    Song.enrich(song.id, song.source, { album: `Real Album`, image: `http://spotify`, artistImage: `http://artist` });
    Song.save({ ...song, title: `Song (new)` });
    const saved = Song.getLibrary().find(s => s.id === `yt1`);
    expect(saved).toMatchObject({ title: `Song (new)`, album: `Real Album`, image: `http://spotify`, artistImage: `http://artist` });
  });
});
