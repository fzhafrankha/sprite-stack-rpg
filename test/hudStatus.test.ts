import { describe, expect, it } from "vitest";
import type { StatusView } from "../src/types/status";
import { statusChange, type StatusShown } from "../src/ui/hud";

const view = (id: StatusView["id"], level: number): StatusView => ({ id, label: id, level });

describe("HUD status diff", () => {
  it("asks for chips when the list changes, bars when only a level moves a step, else nothing", () => {
    const shown: StatusShown = { ids: [], steps: [] };
    expect(statusChange(shown, [])).toBe("none");
    expect(statusChange(shown, [view("cold", 0.5)])).toBe("list");
    expect(statusChange(shown, [view("cold", 0.5)])).toBe("none");
    expect(statusChange(shown, [view("cold", 0.501)])).toBe("none");
    expect(statusChange(shown, [view("cold", 0.6)])).toBe("levels");
    expect(statusChange(shown, [view("cold", 0.6), view("slow", 1)])).toBe("list");
    expect(statusChange(shown, [view("slow", 1), view("cold", 0.6)])).toBe("list");
    expect(statusChange(shown, [])).toBe("list");
  });
});
