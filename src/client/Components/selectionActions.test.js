import { describe, it, expect, vi } from "vitest";
import { doneMessage, planActions, runAction } from "./selectionActions";

const song = n => ({ ID: `id${n}`, Type: "youtube", Name: `Song ${n}` });
const queued = (n, addedBy) => ({ ...song(n), queueId: `q${n}`, addedBy });
const keys = plan => plan.map(action => action.key);
const base = { scope: null, isHost: false, userID: "me", inLibrary: () => false, currentId: null };

describe("planActions for songs", () => {
  it("offers the queue actions and save for songs outside the library", () => {
    expect(keys(planActions({ ...base, songs: [song(1)] }))).toEqual(["queue", "next", "playlist", "save"]);
  });

  it("offers shuffle from three songs", () => {
    expect(keys(planActions({ ...base, songs: [song(1), song(2), song(3)] }))).toContain("shuffle");
    expect(keys(planActions({ ...base, songs: [song(1), song(2)] }))).not.toContain("shuffle");
  });

  it("splits save and unsave by what is already in the library", () => {
    const plan = planActions({ ...base, songs: [song(1), song(2)], inLibrary: s => s.ID === "id1" });
    expect(plan.find(a => a.key === "save").songs.map(s => s.ID)).toEqual(["id2"]);
    expect(plan.find(a => a.key === "unsave").songs.map(s => s.ID)).toEqual(["id1"]);
  });

  it("offers remove from playlist only when every song is in a removable scope", () => {
    const scope = { id: "playlist", songs: [song(1), song(2)], remove: () => {} };
    expect(keys(planActions({ ...base, songs: [song(1)], scope }))).toContain("playlistRemove");
    expect(keys(planActions({ ...base, songs: [song(1), song(5)], scope }))).not.toContain("playlistRemove");
    expect(keys(planActions({ ...base, songs: [song(1)], scope: { ...scope, remove: undefined } }))).not.toContain("playlistRemove");
  });
});

describe("planActions for the queue", () => {
  const songs = [queued(1, "me"), queued(2, "other"), queued(3, null)];

  it("lets hosts move and remove anything except moving the playing song", () => {
    const plan = planActions({ ...base, songs, isHost: true, currentId: "q1" });
    expect(keys(plan)).toEqual(["queueNext", "playlist", "queueRemove"]);
    expect(plan[0].songs.map(s => s.queueId)).toEqual(["q2", "q3"]);
    expect(plan[2].songs).toHaveLength(3);
  });

  it("limits guests to their own songs", () => {
    const plan = planActions({ ...base, songs });
    expect(plan.find(a => a.key === "queueRemove").songs.map(s => s.queueId)).toEqual(["q1"]);
    expect(plan.find(a => a.key === "queueNext").songs.map(s => s.queueId)).toEqual(["q1"]);
  });

  it("still offers playlist when a guest owns none of them", () => {
    expect(keys(planActions({ ...base, songs: [queued(2, "other")] }))).toEqual(["playlist"]);
  });
});

describe("runAction", () => {
  it("sends the songs and toasts", () => {
    const Queue = { AddSongsToQueue: vi.fn(), PlayNext: vi.fn() };
    const ctx = { Queue, notify: vi.fn() };
    runAction(ctx, { key: "queue", songs: [song(1), song(2)] });
    expect(Queue.AddSongsToQueue).toHaveBeenCalledWith([song(1), song(2)]);
    expect(ctx.notify).toHaveBeenCalledWith("Added 2 songs to the queue");
    runAction(ctx, { key: "queueNext", songs: [queued(1), queued(2)] });
    expect(Queue.PlayNext.mock.calls.map(([s]) => s.queueId)).toEqual(["q2", "q1"]);
  });
});

describe("doneMessage", () => {
  it("counts songs", () => {
    expect(doneMessage("queueRemove", 1)).toBe("Removed 1 song from the queue");
    expect(doneMessage("playlistRemove", 4)).toBe("Removed 4 songs from the playlist");
  });
});
