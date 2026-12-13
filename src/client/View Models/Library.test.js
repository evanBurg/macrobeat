import { describe, it, expect } from "vitest";
import Library from "./Library";

const row = (id, title, album) => ({ id, title, album, artist: "X", source: "youtube" });

describe("Library", () => {
  it("numbers songs in the order they were added", () => {
    const library = new Library([row("1", "Old", "B"), row("2", "Newer", "A"), row("3", "Newest", "B")]);
    expect(library.Songs.map(song => song.addedIndex)).toEqual([0, 1, 2]);
    expect(library.Albums.B.Songs.map(song => song.addedIndex)).toEqual([0, 2]);
  });
});
