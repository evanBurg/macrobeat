const YOUTUBE = /^(www\.|m\.|music\.)?youtube\.com$/;
const MIX = /^(RD|UU|LM|FL|WL)/;
const KNOWN = [
  [/(^|\.)soundcloud\.com$/, "SoundCloud link"],
  [/(^|\.)bandcamp\.com$/, "Bandcamp link"]
];

const parse = text => {
  const value = String(text || "").trim();
  if (!/^https?:\/\/\S+$/i.test(value)) return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

// What a pasted link is, in words, or null when the text isn't a web link
export const linkKind = text => {
  const url = parse(text);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  const list = url.searchParams.get("list");
  const music = host === "music.youtube.com";
  if (YOUTUBE.test(host) && list && !MIX.test(list)) return { label: music ? "YouTube Music playlist" : "YouTube playlist", playlist: true };
  if (YOUTUBE.test(host) || host === "youtu.be") return { label: music ? "YouTube Music song" : "YouTube video", playlist: false };
  if (host === "open.spotify.com" || host === "spotify.link" || host.endsWith(".spotify.com")) {
    const type = (url.pathname.match(/\/(track|playlist|album)\//) || [])[1];
    if (type === "playlist" || type === "album") return { label: `Spotify ${type}`, playlist: true };
    return { label: type ? "Spotify track" : "Spotify link", playlist: false };
  }
  const known = KNOWN.find(([pattern]) => pattern.test(host));
  return { label: known ? known[1] : "Web link", playlist: false };
};
