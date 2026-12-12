const LINKS = {
  youtube: id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`,
  deezer: id => `https://www.deezer.com/track/${encodeURIComponent(id)}`,
  spotify: id => `https://open.spotify.com/track/${encodeURIComponent(id)}`
};

const isHttp = value => typeof value === "string" && /^https?:\/\/\S+$/i.test(value);

export const shareLink = track => {
  if (!track || !track.ID) {
    return null;
  }
  const build = LINKS[track.Type];
  if (build) {
    return build(track.ID);
  }
  return ["soundcloud", "bandcamp", "url"].includes(track.Type) && isHttp(track.ID) ? track.ID : null;
};

const copyWithTextarea = text => {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand("copy");
  } finally {
    document.body.removeChild(area);
  }
};

export const copyText = async text => {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Falls through to the textarea copy
    }
  }
  return copyWithTextarea(text);
};

// Resolves to "shared", "copied", "cancelled" or "failed"
export const shareTrack = async track => {
  const url = shareLink(track);
  if (!url) {
    return "failed";
  }
  if (navigator.share) {
    try {
      await navigator.share({ title: track.Name, text: `${track.Name} by ${track.Artist}`, url });
      return "shared";
    } catch (err) {
      if (err && err.name === "AbortError") {
        return "cancelled";
      }
    }
  }
  return (await copyText(url)) ? "copied" : "failed";
};
