const SAMPLE_RATE = 22050;
const BYTES = 2;

// Silent 16-bit mono PCM WAV. iOS rejects odd low-rate clips, and Android only shows a media notification for clips of 5 seconds or more.
export const silentWav = (seconds = 10) => {
  const size = SAMPLE_RATE * seconds * BYTES;
  const buffer = new ArrayBuffer(44 + size);
  const view = new DataView(buffer);
  const str = (offset, text) => [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  str(0, "RIFF");
  view.setUint32(4, 36 + size, true);
  str(8, "WAVE");
  str(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * BYTES, true);
  view.setUint16(32, BYTES, true);
  view.setUint16(34, BYTES * 8, true);
  str(36, "data");
  view.setUint32(40, size, true);
  return buffer;
};

export const createSilentAudioUrl = seconds => URL.createObjectURL(new Blob([silentWav(seconds)], { type: "audio/wav" }));
