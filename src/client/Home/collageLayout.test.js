import { describe, it, expect } from "vitest";
import { collageColumns, collageCapacity, wideCollage } from "./collageLayout";

describe("collageColumns", () => {
  it("never drops below the phone grid", () => {
    expect(collageColumns(300)).toBe(4);
  });

  it("fits about one 160px tile per column", () => {
    expect(collageColumns(1594)).toBe(10);
    expect(collageColumns(1000)).toBe(6);
  });
});

describe("collageCapacity", () => {
  it("leaves room for the big tile", () => {
    expect(collageCapacity(4)).toBe(5);
    expect(collageCapacity(10)).toBe(17);
  });
});

describe("wideCollage", () => {
  it("fills the row when the queue is long", () => {
    expect(wideCollage(1594, 60)).toEqual({ columns: 10, shown: 17, width: null, fillLast: false });
  });

  it("uses fewer plain sized columns for a short queue and fills an odd gap", () => {
    expect(wideCollage(1594, 6)).toEqual({ columns: 5, shown: 6, width: 824, fillLast: true });
  });
});
