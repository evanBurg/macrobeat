import { describe, it, expect } from "vitest";
import { parseDrawing, MAX_POINTS, MAX_STROKES } from "./drawing.js";

const drawing = (strokes, h = 192) => ({ w: 256, h, strokes });
const stroke = (p = [0, 0, 10, 10], c = 0, s = 1) => ({ c, s, p });

describe(`parseDrawing`, () => {
  it(`accepts a valid drawing and keeps only the known fields`, () => {
    const result = parseDrawing({ ...drawing([{ ...stroke([1, 2, 255, 128]), extra: 1 }]), junk: true });
    expect(result).toEqual({ ok: true, drawing: drawing([stroke([1, 2, 255, 128])]) });
  });

  it(`still accepts drawings from the old 2:1 pad, within its height`, () => {
    expect(parseDrawing(drawing([stroke([1, 2, 255, 128])], 128))).toEqual({ ok: true, drawing: drawing([stroke([1, 2, 255, 128])], 128) });
    expect(parseDrawing(drawing([stroke([1, 2, 255, 150])], 128)).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([1, 2, 255, 150])])).ok).toBe(true);
    expect(parseDrawing(drawing([stroke()], 100)).ok).toBe(false);
  });

  it(`accepts a single dot, the biggest allowed point count and the biggest stroke count`, () => {
    expect(parseDrawing(drawing([stroke([5, 5])])).ok).toBe(true);
    expect(parseDrawing(drawing([stroke(Array(MAX_POINTS * 2).fill(1))])).ok).toBe(true);
    expect(parseDrawing(drawing(Array.from({ length: MAX_STROKES }, () => stroke()))).ok).toBe(true);
  });

  it(`rejects too many points across strokes`, () => {
    const half = stroke(Array((MAX_POINTS / 2) * 2).fill(1));
    expect(parseDrawing(drawing([half, half, stroke()]))).toMatchObject({ ok: false });
  });

  it(`rejects too many strokes`, () => {
    expect(parseDrawing(drawing(Array.from({ length: MAX_STROKES + 1 }, () => stroke()))).ok).toBe(false);
  });

  it(`rejects a bad palette index, size, or coordinates`, () => {
    expect(parseDrawing(drawing([stroke([0, 0], 8)])).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([0, 0], -1)])).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([0, 0], 1.5)])).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([0, 0], 0, 3)])).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([0, 0, 1], 0, 1)])).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([257, 0])])).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([0, 193])])).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([0.5, 0])])).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([-1, 0])])).ok).toBe(false);
    expect(parseDrawing(drawing([stroke([`1`, 0])])).ok).toBe(false);
  });

  it(`rejects oversize JSON`, () => {
    expect(parseDrawing({ ...drawing([stroke()]), pad: `x`.repeat(25 * 1024) })).toMatchObject({ ok: false, message: `That drawing is too big` });
  });

  it(`rejects other sizes, empty drawings and non-drawings`, () => {
    expect(parseDrawing({ w: 100, h: 128, strokes: [stroke()] }).ok).toBe(false);
    expect(parseDrawing(drawing([])).ok).toBe(false);
    [null, undefined, `x`, 5, [], { w: 256, h: 128 }, drawing(`nope`)].forEach(value => expect(parseDrawing(value).ok).toBe(false));
  });
});
