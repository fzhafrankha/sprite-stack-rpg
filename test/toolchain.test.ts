import { describe, expect, it } from "vitest";
import { createFrame } from "pixelfx";

describe("toolchain", () => {
  it("imports pixelfx", () => {
    expect(createFrame(4, 3).color.length).toBe(12);
  });
});
