import { describe, it, expect } from "vitest";
import { canEditSong, ownsSong, lastHost, isHostRole } from "./permissions";

describe("guest song permissions", () => {
  it("lets a guest edit only their own songs", () => {
    expect(canEditSong(false, "me", { addedBy: "me" })).toBe(true);
    expect(canEditSong(false, "me", { addedBy: "you" })).toBe(false);
    expect(canEditSong(false, "me", {})).toBe(false);
  });

  it("lets a host edit anything", () => {
    expect(canEditSong(true, "me", { addedBy: "you" })).toBe(true);
  });

  it("needs an id to own a song", () => {
    expect(ownsSong(null, { addedBy: null })).toBe(false);
  });
});

describe("host role", () => {
  it("recognises hosts", () => {
    expect(isHostRole("host")).toBe(true);
    expect(isHostRole("user")).toBe(false);
  });

  it("finds the last host", () => {
    const people = [
      { id: "a", role: "host" },
      { id: "b", role: "user" }
    ];
    expect(lastHost(people, "a")).toBe(true);
    expect(lastHost(people, "b")).toBe(false);
    expect(lastHost([...people, { id: "c", role: "host" }], "a")).toBe(false);
  });
});
