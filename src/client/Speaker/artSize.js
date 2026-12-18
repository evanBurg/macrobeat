const LITE_PX = 600;

// Smaller cover for slow screens; YouTube thumbnails stay (the smaller sizes are letterboxed) and unknown URLs pass through
export const liteArt = url => {
  if (typeof url !== "string" || !url) return url;
  if (/\/\d+x\d+bb\./.test(url)) return url.replace(/\/(\d+)x\1bb\./, (m, n) => (+n > LITE_PX ? `/${LITE_PX}x${LITE_PX}bb.` : m));
  if (/\/\d+x\d+-[0-9a-f]{6}-/.test(url)) return url.replace(/\/(\d+)x\1-/, (m, n) => (+n > LITE_PX ? `/${LITE_PX}x${LITE_PX}-` : m));
  return url;
};
