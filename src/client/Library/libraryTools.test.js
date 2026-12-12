import { describe, it, expect } from "vitest";
import { sortArtists, sortAlbums, sortSongs, sectionsByLetter, letterOf, formatDuration, formatLength, totalSeconds, shuffled, hasPicture, plural } from "./libraryTools";

const song = (Name, Artist, Length = 200) => ({ Name, Artist, Length });

describe("sortArtists", () => {
  const artists = [{ Name: "Zedd" }, { Name: "ABBA" }, { Name: "Dua Lipa" }, { Name: "Bad Bunny" }];

  it("puts the most played first and falls back to A to Z", () => {
    const plays = new Map([["Zedd", 9], ["Dua Lipa", 9], ["ABBA", 2]]);
    expect(sortArtists(artists, "plays", plays).map(a => a.Name)).toEqual(["Dua Lipa", "Zedd", "ABBA", "Bad Bunny"]);
  });

  it("sorts A to Z, ignoring case", () => {
    expect(sortArtists([{ Name: "beck" }, { Name: "Ace" }], "az").map(a => a.Name)).toEqual(["Ace", "beck"]);
  });

  it("is plain A to Z when there are no plays", () => {
    expect(sortArtists(artists, "plays").map(a => a.Name)).toEqual(["ABBA", "Bad Bunny", "Dua Lipa", "Zedd"]);
  });
});

describe("sortSongs", () => {
  const songs = [song("Beta", "Zed"), song("alpha", "Yan"), song("Gamma", "Yan")];

  it("lists the newest first, since the library is oldest first", () => {
    expect(sortSongs(songs, "recent").map(s => s.Name)).toEqual(["Gamma", "alpha", "Beta"]);
  });

  it("sorts by title or by artist then title", () => {
    expect(sortSongs(songs, "az").map(s => s.Name)).toEqual(["alpha", "Beta", "Gamma"]);
    expect(sortSongs(songs, "artist").map(s => s.Name)).toEqual(["alpha", "Gamma", "Beta"]);
  });
});

describe("sortAlbums", () => {
  const albums = [
    { Name: "B", Artist: "X", Songs: [{ addedIndex: 5 }] },
    { Name: "A", Artist: "Y", Songs: [{ addedIndex: 1 }, { addedIndex: 9 }] },
    { Name: "C", Artist: "X", Songs: [{ addedIndex: 3 }] }
  ];

  it("orders by the newest song in each album", () => {
    expect(sortAlbums(albums, "recent").map(a => a.Name)).toEqual(["A", "B", "C"]);
  });

  it("orders by title and by artist", () => {
    expect(sortAlbums(albums, "az").map(a => a.Name)).toEqual(["A", "B", "C"]);
    expect(sortAlbums(albums, "artist").map(a => a.Name)).toEqual(["B", "C", "A"]);
  });
});

describe("sectionsByLetter", () => {
  it("groups a sorted list by first letter, with # for the rest", () => {
    const sections = sectionsByLetter(["1999", "Abba", "Able", "Zed", "écho"], name => name);
    expect(sections.map(s => [s.letter, s.items.length])).toEqual([["#", 1], ["A", 2], ["Z", 1], ["E", 1]]);
  });

  it("finds letters through accents", () => {
    expect(letterOf("Ñandú")).toBe("N");
    expect(letterOf("  ")).toBe("#");
  });
});

describe("durations", () => {
  it("rounds to a readable total", () => {
    expect(formatDuration(0)).toBe("");
    expect(formatDuration(40)).toBe("1 min");
    expect(formatDuration(23 * 60)).toBe("23 min");
    expect(formatDuration(3600)).toBe("1 hr");
    expect(formatDuration(4320)).toBe("1 hr 12 min");
  });

  it("formats a song length", () => {
    expect(formatLength(201)).toBe("3:21");
    expect(formatLength(65)).toBe("1:05");
    expect(formatLength(0)).toBe("");
  });

  it("adds up lengths and skips unknown ones", () => {
    expect(totalSeconds([song("a", "x", 100), song("b", "x", 0), song("c", "x")])).toBe(300);
  });
});

describe("shuffled", () => {
  it("keeps every item without touching the original", () => {
    const original = [1, 2, 3, 4, 5, 6];
    const out = shuffled(original);
    expect([...out].sort()).toEqual(original);
    expect(original).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("is driven by the random source", () => {
    expect(shuffled([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
  });
});

describe("small helpers", () => {
  it("tells real pictures from the placeholder", () => {
    expect(hasPicture("/img/music_placeholder.png")).toBe(false);
    expect(hasPicture("")).toBe(false);
    expect(hasPicture("https://x/y.jpg")).toBe(true);
  });

  it("pluralises", () => {
    expect(plural(1, "song")).toBe("1 song");
    expect(plural(3, "song")).toBe("3 songs");
  });
});
