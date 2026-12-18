import { describe, expect, it } from "vitest";
import { silentWav } from "./silence";

const text = (view, offset, length) => String.fromCharCode(...new Uint8Array(view.buffer, offset, length));

describe("silentWav", () => {
  it("writes a 16-bit 22.05 kHz mono header", () => {
    const view = new DataView(silentWav(6));
    expect(text(view, 0, 4)).toBe("RIFF");
    expect(text(view, 8, 4)).toBe("WAVE");
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(22050);
    expect(view.getUint32(28, true)).toBe(44100);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
  });

  it("is long enough for Android and all silence", () => {
    const buffer = silentWav();
    const view = new DataView(buffer);
    const dataBytes = view.getUint32(40, true);
    expect(dataBytes / 44100).toBeGreaterThanOrEqual(5);
    expect(buffer.byteLength).toBe(44 + dataBytes);
    expect(view.getUint32(4, true)).toBe(36 + dataBytes);
    expect(new Uint8Array(buffer, 44).every(b => b === 0)).toBe(true);
  });
});
