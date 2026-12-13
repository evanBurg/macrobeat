const DIGITS = /^\d{1,20}$/;
const YT_ID = /^[A-Za-z0-9_-]{1,64}$/;

export const ALBUM_SERVICES = [`ytmusic`, `deezer`, `plex`];

const rules = { ytmusic: YT_ID, deezer: DIGITS, plex: DIGITS };

export const validAlbumId = (service, id) => typeof id === `string` && Object.hasOwn(rules, service) && rules[service].test(id);
