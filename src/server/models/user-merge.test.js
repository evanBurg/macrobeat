import { describe, it, expect, beforeEach } from "vitest";
import { db } from "./db.js";
import { User, Chat, Status, Playlist, PlayHistory, QueueState } from "./index.js";
import { resetDb, makeUser, track } from "../services/test-helpers.js";

const addPlay = addedBy =>
  PlayHistory.add({ queueId: `q`, trackKey: `youtube:id1`, track: track(1), addedBy, startedAt: 1, playedMs: 1000, durationMs: 2000, completed: 1 });

const count = (sql, ...args) => db.prepare(sql).get(...args).n;

beforeEach(() => {
  resetDb();
  db.exec(`DELETE FROM library_songs; DELETE FROM queue_state`);
});

describe(`User.merge`, () => {
  it(`moves chat, plays, library songs and playlists to the target and deletes the old row`, () => {
    makeUser(`a`);
    makeUser(`b`);
    Chat.add({ from: `b`, to: null, text: `hi`, drawingJson: null, createdAt: 10 });
    Chat.add({ from: `a`, to: `b`, text: `whisper`, drawingJson: null, createdAt: 11 });
    Chat.add({ from: `c`, to: `b`, text: `psst`, drawingJson: null, createdAt: 12 });
    addPlay(`b`);
    db.prepare(`INSERT INTO library_songs (id, source, title, added_by) VALUES ('s', 'youtube', 'S', 'b')`).run();
    const playlist = Playlist.create({ name: `Mine`, createdBy: `b`, rows: [{ track_json: `{}`, track_key: `k`, added_by: `b`, added_at: 1 }], now: 1 });

    const result = User.merge(`b`, `a`);

    expect(result.unique_id).toBe(`a`);
    expect(User.findUser(`b`)).toBeUndefined();
    expect(Chat.getPage(`a`, 100, 10).map(row => [row.sender, row.recipient, row.text])).toEqual([[`c`, `a`, `psst`], [`a`, null, `hi`]]);
    expect(count(`SELECT COUNT(*) AS n FROM play_history WHERE added_by = 'a'`)).toBe(1);
    expect(count(`SELECT COUNT(*) AS n FROM library_songs WHERE added_by = 'a'`)).toBe(1);
    expect(Playlist.findById(playlist).created_by).toBe(`a`);
    expect(count(`SELECT COUNT(*) AS n FROM playlist_tracks WHERE added_by = 'a'`)).toBe(1);
    expect(count(`SELECT COUNT(*) AS n FROM users WHERE unique_id = 'b'`)).toBe(0);
  });

  it(`keeps the newer chat read marker`, () => {
    makeUser(`a`);
    makeUser(`b`);
    Chat.setRead(`a`, 5);
    Chat.setRead(`b`, 9);
    User.merge(`b`, `a`);
    expect(Chat.getRead(`a`)).toBe(9);
    expect(Chat.getRead(`b`)).toBe(0);
  });

  it(`keeps the target's status, or adopts the old one when there is none`, () => {
    const status = text => ({ text, drawingJson: null, updatedAt: 1, expiresAt: 9e12 });
    makeUser(`a`);
    makeUser(`b`);
    Status.set({ userId: `a`, ...status(`mine`) });
    Status.set({ userId: `b`, ...status(`theirs`) });
    User.merge(`b`, `a`);
    expect(Status.findActive(`a`, 0).text).toBe(`mine`);
    expect(Status.findActive(`b`, 0)).toBeFalsy();

    makeUser(`c`);
    makeUser(`d`);
    Status.clear(`c`);
    Status.set({ userId: `d`, ...status(`only`) });
    User.merge(`d`, `c`);
    expect(Status.findActive(`c`, 0).text).toBe(`only`);
  });

  it(`makes the result a host if either was, and banned if either was`, () => {
    makeUser(`a`, `user`);
    makeUser(`b`, `host`);
    expect(User.merge(`b`, `a`).account_type).toBe(`host`);

    makeUser(`c`, `host`);
    makeUser(`d`, `user`);
    expect(User.merge(`d`, `c`).account_type).toBe(`host`);

    makeUser(`e`);
    makeUser(`f`);
    User.setBanned(`f`, true);
    expect(User.merge(`f`, `e`).banned).toBe(1);
  });

  it(`keeps the target's name`, () => {
    makeUser(`a`);
    makeUser(`b`);
    expect(User.merge(`b`, `a`).user_name).toBe(`A`);
  });

  it(`remembers merged ids so old devices can find the profile, even across chained merges`, () => {
    makeUser(`a`);
    makeUser(`b`);
    makeUser(`c`);
    User.merge(`c`, `b`);
    User.merge(`b`, `a`);
    expect(User.aliasOf(`b`)).toBe(`a`);
    expect(User.aliasOf(`c`)).toBe(`a`);
    expect(User.aliasOf(`a`)).toBeNull();
  });

  it(`heals rows and a recreated profile left under a merged id`, () => {
    makeUser(`a`);
    makeUser(`b`);
    User.merge(`b`, `a`);
    makeUser(`b`);
    QueueState.save({ itemsJson: JSON.stringify({ items: [{ queueId: `q`, track: track(1), addedBy: `b` }], playing: false }), index: 0, repeat: `off`, positionMs: 0, volume: 100 });
    User.healAliases();
    expect(User.findUser(`b`)).toBeFalsy();
    expect(JSON.parse(QueueState.load().items_json).items[0].addedBy).toBe(`a`);
  });

  it(`rewrites addedBy in the saved queue`, () => {
    makeUser(`a`);
    makeUser(`b`);
    const items = [{ queueId: `1`, track: track(1), addedBy: `b` }, { queueId: `2`, track: track(2), addedBy: `z` }];
    QueueState.save({ itemsJson: JSON.stringify({ items, playing: true }), index: 0, repeat: `off`, positionMs: 0, volume: 100 });
    User.merge(`b`, `a`);
    const saved = JSON.parse(QueueState.load().items_json);
    expect(saved.items.map(item => item.addedBy)).toEqual([`a`, `z`]);
    expect(saved.playing).toBe(true);
  });

  it(`merging into a fresh empty row works and a missing source is a no-op`, () => {
    makeUser(`a`);
    User.findOrCreate(`blank`);
    expect(User.merge(`blank`, `a`).unique_id).toBe(`a`);
    expect(User.findUser(`blank`)).toBeUndefined();
    expect(User.merge(`ghost`, `a`).unique_id).toBe(`a`);
  });

  it(`rolls everything back when the target doesn't exist`, () => {
    makeUser(`b`);
    Chat.add({ from: `b`, to: null, text: `hi`, drawingJson: null, createdAt: 10 });
    expect(() => User.merge(`b`, `nobody`)).toThrow();
    expect(User.findUser(`b`)).toBeTruthy();
    expect(Chat.getPage(`b`, 100, 10)[0].sender).toBe(`b`);
  });
});
