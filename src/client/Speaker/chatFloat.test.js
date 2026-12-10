import { describe, expect, it } from "vitest";
import { chatFloatOf, withChat, MAX_CHAT_FLOATING } from "./chatFloat";

describe("chatFloatOf", () => {
  it("floats room messages", () => {
    expect(chatFloatOf({ from: "a", to: null, text: " hi " }, 1, () => 0)).toEqual({ id: 1, from: "a", text: "hi", drawing: null, left: 40, drift: -40 });
  });

  it("never shows whispers or empty messages", () => {
    expect(chatFloatOf({ from: "a", to: "b", text: "secret" }, 1)).toBeNull();
    expect(chatFloatOf({ from: "a", to: null, text: "  " }, 1)).toBeNull();
    expect(chatFloatOf(null, 1)).toBeNull();
  });

  it("keeps drawings and shortens long text", () => {
    const drawing = { strokes: [] };
    expect(chatFloatOf({ from: "a", to: null, text: "", drawing }, 1).drawing).toBe(drawing);
    const long = chatFloatOf({ from: "a", to: null, text: "x".repeat(300) }, 1).text;
    expect(long).toHaveLength(140);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("withChat", () => {
  it("keeps only the newest few", () => {
    let list = [];
    for (let i = 0; i < 10; i++) list = withChat(list, { id: i });
    expect(list).toHaveLength(MAX_CHAT_FLOATING);
    expect(list.at(-1).id).toBe(9);
  });
});
