// Dev-only stand-in for GET /api/stats, built from the library. Enabled with ?fixture=1 in `vite dev`.
const track = song => ({
  ID: song.ID,
  Type: song.Type,
  Name: song.Name,
  Artist: song.Artist,
  Album: song.Album,
  Image: song.Image,
  ArtistImage: song.ArtistImage,
  Length: song.Length
});

export const fixtureStats = (songs, users) => {
  const tracks = songs.map(track);
  const artists = [...new Set(tracks.map(t => t.Artist))];
  return {
    recentlyPlayed: tracks.slice(0, 8),
    mostPlayed: tracks.slice(0, 8).map((t, i) => ({ track: t, plays: 12 - i })),
    recentlyAdded: tracks.slice(-8).reverse(),
    topArtists: artists.slice(0, 8).map((name, i) => ({ name, image: tracks.find(t => t.Artist === name).ArtistImage, plays: 20 - i * 2 })),
    topContributors: users.map((user, i) => ({ user, plays: 9 - i }))
  };
};
