import { describe, it, expect } from "vitest";
import { createLibrarySync, libraryDelta, libraryVersion } from "./library-sync.js";

const song = (id, title = `Song ${id}`) => ({ id: `${id}`, source: `youtube`, title });

describe(`libraryDelta`, () => {
  it(`lists new and changed songs and the keys of removed ones`, () => {
    const before = [song(1), song(2), song(3)];
    const after = [song(1), song(2, `Renamed`), song(4)];
    expect(libraryDelta(before, after)).toEqual({ upserts: [song(2, `Renamed`), song(4)], removed: [`youtube:3`] });
  });
});

describe(`createLibrarySync`, () => {
  it(`versions by content and sends nothing when nothing changed`, () => {
    let rows = [song(1)];
    const sync = createLibrarySync({ load: () => rows });
    expect(sync.current().version).toBe(libraryVersion([song(1)]));
    expect(sync.change()).toBeNull();
    const first = sync.current().version;
    rows = [song(1), song(2)];
    expect(sync.change()).toEqual({ from: first, version: libraryVersion(rows), upserts: [song(2)], removed: [] });
    expect(sync.current()).toEqual({ songs: rows, version: libraryVersion(rows) });
  });
});
