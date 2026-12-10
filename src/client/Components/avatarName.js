export const avatarUrl = (id, avatarVersion) => (id ? `/api/user/${id}/avatar${avatarVersion ? `?v=${avatarVersion}` : ""}` : null);

export const initialsOf = name => {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? [...words[0]].slice(0, 2) : [[...words[0]][0], [...words[words.length - 1]][0]];
  return letters.join("").toUpperCase();
};

export const hueOf = name => {
  let hash = 0;
  for (const char of String(name || "")) hash = (hash * 31 + char.codePointAt(0)) % 360;
  return hash;
};
