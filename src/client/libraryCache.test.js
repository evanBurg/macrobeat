import { describe, it, expect } from "vitest";
import { applyLibraryDelta } from "./libraryCache";

const song = (id, title = `Song ${id}`) => ({ id: `${id}`, source: "youtube", title });

describe("applyLibraryDelta", () => {
  it("updates in place, drops removed songs and appends new ones", () => {
    const songs = [song(1), song(2), song(3)];
    const next = applyLibraryDelta(songs, { upserts: [song(4), song(2, "Renamed")], removed: ["youtube:1"] });
    expect(next).toEqual([song(2, "Renamed"), song(3), song(4)]);
  });

  it("leaves the list alone for an empty delta", () => {
    expect(applyLibraryDelta([song(1)], {})).toEqual([song(1)]);
  });
});
