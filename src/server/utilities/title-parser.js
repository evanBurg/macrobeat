const NOISE_WORD = /\b(?:official|oficial|music|video|audio|lyrics?|lyric|visuali[sz]er|hd|hq|4k|1080p|720p|explicit|remaster(?:ed)?|in|with|full|\d{4})\b/gi;
const GROUP = /\s*[([]([^)\]]*)[)\]]/g;
const FEATURED_GROUP = /^(?:ft|feat|featuring)\b\.?\s*(.+)$/i;
const FEATURED_TAIL = /\s+(?:ft|feat|featuring)\.?\s+(.+)$/i;
const NOISE_TAIL = /(?:\s+[-–—]\s+|\s+)(?:official(?:\s+music)?(?:\s+(?:video|audio|lyric\s+video|visuali[sz]er))?|(?:official\s+)?lyric\s+video|(?:with\s+)?lyrics|music\s+video|hd|hq|4k|1080p)\s*$/i;
const SEPARATOR = /\s+[-–—]\s+/;
const QUOTED = /^(.+?)\s+["“”](.{2,}?)["“”]\s*$/;
const CHANNEL_NOISE = /\s*(?:-\s*topic|vevo|official|music|records|channel)$/i;

const squash = text => text.replace(/\s+/g, ` `).trim();

const isNoise = text => /[a-z]/i.test(text) && text.replace(NOISE_WORD, ``).replace(/[\s,/&+-]+/g, ``) === ``;

/** Channel name without " - Topic", VEVO and the like. */
export const cleanChannel = channel => {
  let name = squash(String(channel ?? ``));
  for (let before = ``; before !== name; ) {
    before = name;
    name = name.replace(CHANNEL_NOISE, ``).trim();
  }
  return name || null;
};

// Drops "(Official Video)"-style groups, keeps the rest; "(feat. X)" groups are returned separately
const takeGroups = text => {
  let featured = null;
  const kept = text.replace(GROUP, (whole, inner) => {
    const feat = inner.trim().match(FEATURED_GROUP);
    if (feat) {
      featured ??= squash(feat[1]);
      return ``;
    }
    return isNoise(inner) ? `` : whole;
  });
  return { text: squash(kept), featured };
};

const takeTails = text => {
  let out = text;
  let featured = null;
  for (let before = ``; before !== out; ) {
    before = out;
    out = out.replace(NOISE_TAIL, ``).trim();
    const feat = out.match(FEATURED_TAIL);
    if (feat) {
      featured ??= squash(feat[1]);
      out = out.replace(FEATURED_TAIL, ``).trim();
    }
  }
  return { text: out, featured };
};

const clean = text => {
  const groups = takeGroups(text);
  const tails = takeTails(groups.text);
  return { text: tails.text, featured: groups.featured ?? tails.featured };
};

/**
 * Splits a video title into `{ artist, title, featured }`. The channel stands in for the artist
 * when the title has no "Artist - Title" shape; `artist` is null when neither works.
 */
export const parseTitle = (raw, channel = null) => {
  // "Song | Channel": whatever follows a pipe is the uploader or more noise
  const whole = clean(squash(String(raw ?? ``).split(`|`)[0]));
  let artist = null;
  let title = whole.text;
  let featured = whole.featured;

  const quoted = whole.text.match(QUOTED);
  if (SEPARATOR.test(whole.text)) {
    const [first, ...rest] = whole.text.split(SEPARATOR);
    const parts = { artist: clean(first), title: clean(rest.join(` - `)) };
    artist = parts.artist.text;
    title = parts.title.text;
    featured ??= parts.title.featured ?? parts.artist.featured;
  } else if (quoted) {
    artist = quoted[1].trim();
    title = quoted[2].trim();
  } else {
    artist = cleanChannel(channel);
  }

  return { artist: artist || null, title: title || whole.text, featured };
};
