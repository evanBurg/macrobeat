import { describe, it, expect } from "vitest";
import { NONE, allPicked, isPicked, positionsOf, selectAllEntries, songKey, songsOf, toggleEntry, rangeEntries, clickPick } from "./selection";

const song = n => ({ ID: `id${n}`, Type: "youtube", Name: `Song ${n}` });
const scope = (id, songs) => ({ id, songs });

describe("songKey", () => {
  it("uses the queue id for queued songs and type plus id otherwise", () => {
    expect(songKey({ queueId: "q1", ID: "a", Type: "youtube" })).toBe("q1");
    expect(songKey(song(1))).toBe("youtube:id1");
  });
});

describe("toggleEntry", () => {
  it("picks in order and unpicks", () => {
    let sel = toggleEntry(NONE, song(2));
    sel = toggleEntry(sel, song(1));
    expect(songsOf(sel).map(s => s.ID)).toEqual(["id2", "id1"]);
    sel = toggleEntry(sel, song(2));
    expect(songsOf(sel).map(s => s.ID)).toEqual(["id1"]);
    expect(isPicked(sel, songKey(song(1)))).toBe(true);
  });

  it("ends selecting when the last song is unpicked", () => {
    expect(toggleEntry(toggleEntry(NONE, song(1)), song(1))).toBe(NONE);
  });

  it("keeps the scope while picking from one list and drops it across lists", () => {
    const a = scope("a", [song(1), song(2)]);
    let sel = toggleEntry(NONE, song(1), a);
    sel = toggleEntry(sel, song(2), a);
    expect(sel.scope).toBe(a);
    sel = toggleEntry(sel, song(9), scope("b", []));
    expect(sel.scope).toBeNull();
    expect(toggleEntry(toggleEntry(NONE, song(1), a), song(2)).scope).toBeNull();
  });
});

describe("selectAllEntries", () => {
  it("adds the rest of the list after what was picked, without repeats", () => {
    const a = scope("a", [song(1), song(2), song(3), song(1)]);
    const sel = selectAllEntries(toggleEntry(NONE, song(3), a));
    expect(songsOf(sel).map(s => s.ID)).toEqual(["id3", "id1", "id2"]);
    expect(allPicked(sel)).toBe(true);
  });

  it("does nothing without a scope", () => {
    const sel = toggleEntry(NONE, song(1));
    expect(selectAllEntries(sel)).toBe(sel);
    expect(allPicked(sel)).toBe(false);
  });
});

describe("positionsOf", () => {
  it("finds the list positions of the picked songs", () => {
    expect(positionsOf([song(3), song(1)], [song(1), song(2), song(3)])).toEqual([0, 2]);
    expect(positionsOf([song(9)], [song(1)])).toEqual([]);
  });
});

describe("rangeEntries", () => {
  const songs = ["a", "b", "c", "d", "e"].map(id => ({ ID: id, Type: "youtube" }));
  const scope = { id: "search", songs };
  it("picks everything between the last pick and the clicked song", () => {
    const one = toggleEntry(NONE, songs[1], scope);
    const run = rangeEntries(one, songs[3], scope);
    expect(run.entries.map(e => e.song.ID)).toEqual(["b", "c", "d"]);
  });
  it("works upwards too", () => {
    const one = toggleEntry(NONE, songs[3], scope);
    expect(rangeEntries(one, songs[0], scope).entries.map(e => e.song.ID)).toEqual(["d", "a", "b", "c"]);
  });
  it("just picks the song when there is nothing to start from", () => {
    expect(rangeEntries(NONE, songs[2], scope).entries.map(e => e.song.ID)).toEqual(["c"]);
  });
});

describe("clickPick", () => {
  it("reads the modifier keys", () => {
    expect(clickPick({ shiftKey: true })).toBe("range");
    expect(clickPick({ ctrlKey: true })).toBe("toggle");
    expect(clickPick({ metaKey: true })).toBe("toggle");
    expect(clickPick({})).toBe(null);
    expect(clickPick(undefined)).toBe(null);
  });
});
