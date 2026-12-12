// One line: whitespace collapses to single spaces and control characters go
export const cleanLine = value =>
  typeof value === `string` ? value.replace(/\s+/g, ` `).replace(/\p{Cc}/gu, ``).trim() : ``;

// Several lines: keeps single line breaks, drops control characters and runs of blank lines
export const cleanBlock = value =>
  typeof value === `string`
    ? value
        .replace(/\r\n?/g, `\n`)
        .replace(/[^\S\n]+/g, ` `)
        .replace(/[^\P{Cc}\n]/gu, ``)
        .replace(/ ?\n ?/g, `\n`)
        .replace(/\n{3,}/g, `\n\n`)
        .trim()
    : ``;

export const charCount = text => [...text].length;
