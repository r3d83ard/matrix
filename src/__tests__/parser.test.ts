import { describe, expect, it } from "vitest";
import { parseMacroFiles } from "../parser/parser";
import { O9802, O9810, makeHarness } from "./fixtures";

describe("parseMacroFiles", () => {
  it("parses O programs, labels, and word blocks from the O9810 fixture", () => {
    const parsed = parseMacroFiles([
      { name: "main.nc", content: makeHarness({ A: 1, B: 10, C: 1 }) },
      { name: "probe.nc", content: O9810 },
      { name: "alarm.nc", content: O9802 }
    ]);

    expect(parsed.entryCandidates).toEqual([9000, 9802, 9810]);
    expect(parsed.programs[9810]).toBeDefined();
    expect(parsed.programs[9810].labels[900]).toBeTypeOf("number");
    expect(parsed.programs[9810].labels[904]).toBeTypeOf("number");

    const g31X = parsed.programs[9810].blocks.find(
      (block) => block.kind === "words" && block.source.block.includes("G31 X#6")
    );
    if (!g31X || g31X.kind !== "words") {
      throw new Error("Expected G31 X#6 block to be present");
    }

    expect(g31X.words.some((word) => word.letter === "G" && word.raw === "31")).toBe(true);
    expect(g31X.words.some((word) => word.letter === "X" && word.raw === "#6")).toBe(true);
    expect(g31X.words.some((word) => word.letter === "F" && word.raw === "#21")).toBe(true);
  });
});
