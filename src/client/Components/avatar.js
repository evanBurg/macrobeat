export const avatarUrl = (id, avatarVersion) =>
  id && avatarVersion ? `/api/user/${id}/avatar?v=${avatarVersion}` : "/img/music_placeholder.png";
