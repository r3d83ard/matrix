import { describe, expect, it } from "vitest";
import { simulateMacro } from "../runtime/executor";
import { MacroRuntimeError, MacroSourceFile } from "../types/macro";
import { O9802, O9810, makeHarness } from "./fixtures";

function run(files: MacroSourceFile[], entryProgram: number, overrides?: {
  vars?: Record<number, number>;
  triggerX?: { mode: "hit"; distance: number } | { mode: "no_trigger" };
  triggerY?: { mode: "hit"; distance: number } | { mode: "no_trigger" };
  triggerZ?: { mode: "hit"; distance: number } | { mode: "no_trigger" };
  guards?: { maxSteps: number; maxCallDepth: number; maxLoopIterations: number };
}) {
  return simulateMacro({
    files,
    entryProgram,
    initialSystemVars: {
      5021: 1,
      5022: 2,
      5023: 30,
      510: 2,
      526: 100,
      530: 120,
      532: 20,
      533: 15,
      ...(overrides?.vars ?? {})
    },
    g31TriggerProfile: {
      X: overrides?.triggerX ?? { mode: "hit", distance: 5 },
      Y: overrides?.triggerY ?? { mode: "hit", distance: 5 },
      Z: overrides?.triggerZ ?? { mode: "hit", distance: 2 }
    },
    guards: overrides?.guards ?? {
      maxSteps: 200000,
      maxCallDepth: 32,
      maxLoopIterations: 50000
    }
  });
}

describe("O9810 runtime", () => {
  it("runs happy path and captures hit position", () => {
    const files = [
      { name: "main.nc", content: makeHarness({ A: 1, B: 10, C: 1, D: 0 }) },
      { name: "probe.nc", content: O9810 },
      { name: "alarm.nc", content: O9802 }
    ];

    const { result } = run(files, 9000);

    expect(result.finalVars[585]).toBe(1);
    expect(result.finalVars[584]).toBeCloseTo(6, 6);
    expect(result.finalVars[5021]).toBeCloseTo(6, 6);
    expect(result.finalVars[5023]).toBeCloseTo(100, 6);

    const skip = result.segments.find((segment) => segment.type === "skip");
    expect(skip).toBeDefined();
    expect(skip?.feed).toBeCloseTo(120, 6);

    const machineRapid = result.segments.find((segment) => segment.type === "machine_rapid");
    expect(machineRapid).toBeDefined();
  });

  it("follows no-trigger path and calls O9802 with 921 alarm", () => {
    const files = [
      { name: "main.nc", content: makeHarness({ A: 1, B: 10, C: 1, D: 0 }) },
      { name: "probe.nc", content: O9810 },
      { name: "alarm.nc", content: O9802 }
    ];

    const { result } = run(files, 9000, {
      triggerX: { mode: "no_trigger" }
    });

    expect(result.finalVars[584]).toBe(0);
    expect(result.finalVars[900]).toBe(921);
    expect(result.finalVars[901]).toBe(921);
  });

  it("dispatches axis invalid alarm 923", () => {
    const files = [
      { name: "main.nc", content: makeHarness({ A: 4, B: 10, C: 1 }) },
      { name: "probe.nc", content: O9810 },
      { name: "alarm.nc", content: O9802 }
    ];

    const { result } = run(files, 9000);
    expect(result.finalVars[900]).toBe(923);
    expect(result.finalVars[901]).toBe(923);
  });

  it("dispatches mode invalid alarm 924", () => {
    const files = [
      { name: "main.nc", content: makeHarness({ A: 1, B: 10, C: 3 }) },
      { name: "probe.nc", content: O9810 },
      { name: "alarm.nc", content: O9802 }
    ];

    const { result } = run(files, 9000);
    expect(result.finalVars[900]).toBe(924);
    expect(result.finalVars[901]).toBe(924);
  });

  it("dispatches stroke zero alarm 925", () => {
    const files = [
      { name: "main.nc", content: makeHarness({ A: 1, B: 0, C: 1 }) },
      { name: "probe.nc", content: O9810 },
      { name: "alarm.nc", content: O9802 }
    ];

    const { result } = run(files, 9000);
    expect(result.finalVars[900]).toBe(925);
    expect(result.finalVars[901]).toBe(925);
  });

  it("dispatches safe-z alarm 920", () => {
    const files = [
      { name: "main.nc", content: makeHarness({ A: 1, B: 10, C: 1 }) },
      { name: "probe.nc", content: O9810 },
      { name: "alarm.nc", content: O9802 }
    ];

    const { result } = run(files, 9000, { vars: { 526: 0 } });
    expect(result.finalVars[900]).toBe(920);
    expect(result.finalVars[901]).toBe(920);
  });

  it("handles Z-axis negative probing direction", () => {
    const files = [
      { name: "main.nc", content: makeHarness({ A: 3, B: 5, C: 1 }) },
      { name: "probe.nc", content: O9810 },
      { name: "alarm.nc", content: O9802 }
    ];

    const { result } = run(files, 9000, {
      triggerZ: { mode: "hit", distance: 2 }
    });

    const skip = result.segments.find((segment) => segment.type === "skip");
    expect(skip).toBeDefined();
    expect(skip!.to.z).toBeCloseTo(28, 6);
    expect(skip!.to.z).toBeLessThan(skip!.from.z);
  });

  it("changes tolerance branch behavior by #510 units mode", () => {
    const files = [
      { name: "main.nc", content: makeHarness({ A: 1, B: 10, C: 1 }) },
      { name: "probe.nc", content: O9810 },
      { name: "alarm.nc", content: O9802 }
    ];

    const inch = run(files, 9000, {
      vars: { 510: 1 },
      triggerX: { mode: "hit", distance: 9.995 }
    });

    const metric = run(files, 9000, {
      vars: { 510: 2 },
      triggerX: { mode: "hit", distance: 9.995 }
    });

    expect(inch.result.finalVars[585]).toBe(1);
    expect(metric.result.finalVars[900]).toBe(921);
  });

  it("throws when called macro target is missing", () => {
    const files = [
      { name: "main.nc", content: makeHarness({ A: 1, B: 10, C: 1 }) },
      { name: "probe.nc", content: O9810 }
    ];

    expect(() =>
      run(files, 9000, {
        triggerX: { mode: "no_trigger" }
      })
    ).toThrowError(MacroRuntimeError);

    try {
      run(files, 9000, {
        triggerX: { mode: "no_trigger" }
      });
    } catch (error) {
      if (!(error instanceof MacroRuntimeError)) {
        throw error;
      }
      expect(error.detail.code).toBe("E_CALL_TARGET_NOT_FOUND");
    }
  });
});

describe("guardrails", () => {
  it("stops runaway loops via E_GUARD_LOOP_LIMIT", () => {
    const loopProgram = `
%
O7001
WHILE[1 EQ 1] DO1
#100 = #100 + 1
END1
M99
%
`;

    expect(() =>
      run(
        [{ name: "loop.nc", content: loopProgram }],
        7001,
        { guards: { maxSteps: 5000, maxCallDepth: 16, maxLoopIterations: 12 } }
      )
    ).toThrowError(MacroRuntimeError);

    try {
      run(
        [{ name: "loop.nc", content: loopProgram }],
        7001,
        { guards: { maxSteps: 5000, maxCallDepth: 16, maxLoopIterations: 12 } }
      );
    } catch (error) {
      if (!(error instanceof MacroRuntimeError)) {
        throw error;
      }
      expect(error.detail.code).toBe("E_GUARD_LOOP_LIMIT");
    }
  });

  it("stops recursive macro calls via E_GUARD_CALL_DEPTH", () => {
    const recursiveProgram = `
%
O7002
G65 P7002
M99
%
`;

    try {
      run(
        [{ name: "rec.nc", content: recursiveProgram }],
        7002,
        { guards: { maxSteps: 1000, maxCallDepth: 6, maxLoopIterations: 100 } }
      );
      throw new Error("Expected recursion guard to throw");
    } catch (error) {
      if (!(error instanceof MacroRuntimeError)) {
        throw error;
      }
      expect(error.detail.code).toBe("E_GUARD_CALL_DEPTH");
    }
  });
});
