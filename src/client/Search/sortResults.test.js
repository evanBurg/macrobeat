import { describe, expect, it } from "vitest";
import { sortResults, sortsFor } from "./sortResults";

const entry = (Name, Artist, Length, rank = 0) => ({ song: { Name, Artist, Length }, rank });
const names = list => list.map(e => e.song.Name);

const list = [entry("b side", "Zed", 200, 5), entry("Alpha", "Unknown", 0, 50), entry("charlie", "Abe", 300, 9), entry("Delta", "abe", 100, 1)];

describe("sortResults", () => {
  it("leaves best match alone", () => {
    expect(sortResults(list, "relevance")).toBe(list);
  });

  it("sorts titles and artists ignoring case, with unknown artists last", () => {
    expect(names(sortResults(list, "title"))).toEqual(["Alpha", "b side", "charlie", "Delta"]);
    expect(names(sortResults(list, "artist"))).toEqual(["charlie", "Delta", "b side", "Alpha"]);
  });

  it("sorts by length, with missing lengths at the short end last", () => {
    expect(names(sortResults(list, "shortest"))).toEqual(["Delta", "b side", "charlie", "Alpha"]);
    expect(names(sortResults(list, "longest"))).toEqual(["charlie", "b side", "Delta", "Alpha"]);
  });

  it("sorts by popularity", () => {
    expect(names(sortResults(list, "popular"))).toEqual(["Alpha", "charlie", "b side", "Delta"]);
  });

  it("keeps relevance order between ties", () => {
    const tied = [entry("x", "A", 100), entry("y", "A", 100), entry("z", "A", 100)];
    expect(names(sortResults(tied, "artist"))).toEqual(["x", "y", "z"]);
  });
});

describe("sortsFor", () => {
  it("offers popularity only when the platform reports it", () => {
    expect(sortsFor(list).map(s => s.value)).toContain("popular");
    expect(sortsFor([entry("a", "b", 1)]).map(s => s.value)).not.toContain("popular");
  });
});
