export const CODE_LENGTH = 6;

export const linkCodeFromPath = pathname => (pathname.match(/^\/link\/([^/]+)\/?$/) || [])[1];

// Same cleaning the server does, so what people type or paste lines up
export const cleanCode = value => (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);

export const linkUrl = (joinUrl, code) => `${joinUrl.replace(/\/+$/, "")}/link/${code}`;

export const secondsLeft = (expiresAt, now = Date.now()) => Math.max(0, Math.ceil((expiresAt - now) / 1000));

export const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

// Spaced so it reads like two chunks of three
export const spaced = code => `${code.slice(0, 3)} ${code.slice(3)}`;
