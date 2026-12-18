export const APP_TITLE = "Macrobeat";

export const tabTitle = (song, playing) => {
  if (!song || !song.Name) return APP_TITLE;
  const name = song.Artist ? `${song.Name} - ${song.Artist}` : song.Name;
  return playing ? `▶ ${name}` : name;
};

let originalIcon = null;

// The tab icon shows the current song's art and goes back to the logo when nothing plays
export const setTabIcon = image => {
  const link = document.querySelector("link[rel='icon']");
  if (!link) return;
  if (originalIcon === null) originalIcon = { href: link.getAttribute("href"), type: link.getAttribute("type") };
  const href = image || originalIcon.href;
  if (link.getAttribute("href") === href) return;
  link.setAttribute("href", href);
  if (image) link.removeAttribute("type");
  else if (originalIcon.type) link.setAttribute("type", originalIcon.type);
};
