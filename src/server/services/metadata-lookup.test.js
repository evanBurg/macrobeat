import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock(`./deezer-service.js`, () => ({ findTracks: vi.fn(), findArtistImage: vi.fn() }));
vi.mock(`./itunes-service.js`, () => ({ findTracks: vi.fn() }));
vi.mock(`./spotify-service.js`, () => ({ status: vi.fn(), search: vi.fn(), attemptFindArtistImage: vi.fn() }));

const deezer = await import(`./deezer-service.js`);
const itunes = await import(`./itunes-service.js`);
const spotify = await import(`./spotify-service.js`);
const { lookupTrackFields, findCatalogMatch, isConfidentMatch, findArtistImage } = await import(`./metadata-lookup.js`);

const found = (title, artist, album, image, lengthS = 320) => ({ id: `1`, title, artist, album, image, lengthS });
const video = (ID, Name = `Daft Punk - One More Time (Official Video)`) => ({ ID, Type: `youtube`, Name, Artist: `Daft Punk`, Length: 322 });

beforeEach(() => {
  vi.spyOn(console, `log`).mockImplementation(() => {});
  [deezer.findTracks, deezer.findArtistImage, itunes.findTracks, spotify.search, spotify.attemptFindArtistImage].forEach(fn => {
    fn.mockReset();
    fn.mockResolvedValue([]);
  });
  deezer.findArtistImage.mockResolvedValue(false);
  spotify.status.mockReturnValue({ on: false });
});

afterEach(() => vi.restoreAllMocks());

describe(`lookupTrackFields`, () => {
  it(`returns clean display fields from Deezer and looks each track up once`, async () => {
    deezer.findTracks.mockResolvedValue([{ ...found(`One More Time`, `Daft Punk`, `Discovery`, `http://dz/1000.jpg`), artistImage: `http://dz/artist.jpg` }]);
    const fields = await lookupTrackFields(video(`once`));
    expect(fields).toEqual({ Name: `One More Time`, Artist: `Daft Punk`, Album: `Discovery`, Image: `http://dz/1000.jpg`, ArtistImage: `http://dz/artist.jpg` });
    expect(deezer.findTracks).toHaveBeenCalledWith({ artist: `Daft Punk`, title: `One More Time`, lengthS: 322 });
    await lookupTrackFields(video(`once`, `different title`));
    expect(deezer.findTracks).toHaveBeenCalledTimes(1);
  });

  it(`fills in SoundCloud tracks too`, async () => {
    deezer.findTracks.mockResolvedValue([found(`One More Time`, `Daft Punk`, `Discovery`, `http://dz/1000.jpg`)]);
    expect(await lookupTrackFields({ ...video(`sc`), Type: `soundcloud` })).toMatchObject({ Album: `Discovery`, Image: `http://dz/1000.jpg` });
  });

  it(`falls back to iTunes when Deezer has no match`, async () => {
    itunes.findTracks.mockResolvedValue([found(`One More Time`, `Daft Punk`, `Discovery`, `http://it/1000x1000bb.jpg`)]);
    const fields = await lookupTrackFields(video(`itunes`));
    expect(fields).toMatchObject({ Album: `Discovery`, Image: `http://it/1000x1000bb.jpg` });
    expect(spotify.search).not.toHaveBeenCalled();
  });

  it(`asks Spotify last, and only when it works`, async () => {
    spotify.status.mockReturnValue({ on: true });
    spotify.search.mockResolvedValue([found(`One More Time`, `Daft Punk`, `Discovery`, `http://sp/640.jpg`)]);
    expect(await lookupTrackFields(video(`spotify`))).toMatchObject({ Image: `http://sp/640.jpg` });
  });

  it(`remembers a miss, but not a failure`, async () => {
    expect(await lookupTrackFields(video(`miss`))).toBeNull();
    await lookupTrackFields(video(`miss`));
    expect(deezer.findTracks).toHaveBeenCalledTimes(1);

    deezer.findTracks.mockRejectedValue(new Error(`offline`));
    expect(await lookupTrackFields(video(`failed`))).toBeNull();
    await lookupTrackFields(video(`failed`));
    expect(deezer.findTracks).toHaveBeenCalledTimes(3);
  });

  it(`skips tracks that already come from a catalog`, async () => {
    expect(await lookupTrackFields({ ID: `1`, Type: `deezer`, Name: `x`, Artist: `y` })).toBeNull();
    expect(deezer.findTracks).not.toHaveBeenCalled();
  });
});

describe(`isConfidentMatch`, () => {
  const wanted = { artist: `Daft Punk`, title: `One More Time`, lengthS: 322 };

  it(`needs matching title, artist and a similar length`, () => {
    expect(isConfidentMatch(wanted, found(`One More Time`, `Daft Punk`, `Discovery`, `x`, 320))).toBe(true);
    expect(isConfidentMatch(wanted, found(`One More Time (Radio Edit)`, `Daft Punk`, `x`, `x`, 320))).toBe(true);
    expect(isConfidentMatch(wanted, found(`One Last Time`, `Daft Punk`, `x`, `x`, 320))).toBe(false);
    expect(isConfidentMatch(wanted, found(`One More Time`, `Tribute Band`, `x`, `x`, 320))).toBe(false);
    expect(isConfidentMatch(wanted, found(`One More Time`, `Daft Punk`, `x`, `x`, 60))).toBe(false);
    expect(isConfidentMatch({ ...wanted, artist: null }, found(`One More Time`, `Daft Punk`, `x`, `x`))).toBe(false);
  });
});

describe(`findCatalogMatch`, () => {
  it(`reports an incomplete search when a catalog fails`, async () => {
    deezer.findTracks.mockRejectedValue(new Error(`offline`));
    expect(await findCatalogMatch({ artist: `A`, title: `B` })).toEqual({ match: null, complete: false });
  });
});

describe(`findArtistImage`, () => {
  it(`prefers Deezer and stores the result`, async () => {
    deezer.findArtistImage.mockResolvedValue(`http://dz/artist.jpg`);
    expect(await findArtistImage(`Stored Artist`)).toBe(`http://dz/artist.jpg`);
    expect(await findArtistImage(`Stored Artist`)).toBe(`http://dz/artist.jpg`);
    expect(deezer.findArtistImage).toHaveBeenCalledTimes(1);
  });

  it(`falls back to Spotify only when it is on`, async () => {
    expect(await findArtistImage(`Nobody`)).toBe(false);
    expect(spotify.attemptFindArtistImage).not.toHaveBeenCalled();
    spotify.status.mockReturnValue({ on: true });
    spotify.attemptFindArtistImage.mockResolvedValue(`http://sp/a.jpg`);
    expect(await findArtistImage(`Other Nobody`)).toBe(`http://sp/a.jpg`);
  });
});
