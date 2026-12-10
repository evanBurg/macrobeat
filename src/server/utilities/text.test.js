import { describe, it, expect } from "vitest";
import { cleanLine, cleanBlock, charCount } from "./text.js";

describe(`cleanLine`, () => {
  it(`trims, collapses whitespace and strips control characters`, () => {
    expect(cleanLine(`  hi \t there\n\nfriend \u0007\u0000!  `)).toBe(`hi there friend !`);
  });

  it(`keeps emoji and gives an empty string for non-strings`, () => {
    expect(cleanLine(`party 👨‍👩‍👧`)).toBe(`party 👨‍👩‍👧`);
    expect(cleanLine(null)).toBe(``);
    expect(cleanLine(5)).toBe(``);
  });
});

describe(`cleanBlock`, () => {
  it(`keeps single line breaks but not runs of them or control characters`, () => {
    expect(cleanBlock(`a  b\r\nc\n\n\n\nd\u0007`)).toBe(`a b\nc\n\nd`);
  });
});

describe(`charCount`, () => {
  it(`counts characters, not UTF-16 units`, () => expect(charCount(`a😀`)).toBe(2));
});
