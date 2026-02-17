import { describe, expect, it } from "vitest";
import { simulateMacro } from "../runtime/executor";
import { MacroRuntimeError } from "../types/macro";

describe("integration scenarios", () => {
  it("executes G91 stroke then G53 retract with expected segment types", () => {
    const program = `
%
O1000
G91
G0 X5
G90
G53 G0 Z50
M99
%
`;

    const { result } = simulateMacro({
      files: [{ name: "prog.nc", content: program }],
      entryProgram: 1000,
      initialSystemVars: {
        5021: 1,
        5022: 2,
        5023: 3,
        510: 2,
        526: 0,
        530: 100,
        532: 25,
        533: 25
      },
      g31TriggerProfile: {
        X: { mode: "hit", distance: 5 },
        Y: { mode: "hit", distance: 5 },
        Z: { mode: "hit", distance: 5 }
      },
      guards: {
        maxSteps: 1000,
        maxCallDepth: 8,
        maxLoopIterations: 100
      }
    });

    expect(result.segments).toHaveLength(2);
    expect(result.segments[0].type).toBe("rapid");
    expect(result.segments[0].to.x).toBe(6);
    expect(result.segments[1].type).toBe("machine_rapid");
    expect(result.segments[1].to.z).toBe(50);
  });

  it("fails fast on unsupported codes with line information", () => {
    const program = `
%
O1001
G18
M99
%
`;

    try {
      simulateMacro({
        files: [{ name: "bad.nc", content: program }],
        entryProgram: 1001,
        initialSystemVars: {
          5021: 0,
          5022: 0,
          5023: 0,
          510: 2,
          526: 0,
          530: 100,
          532: 25,
          533: 25
        },
        g31TriggerProfile: {
          X: { mode: "hit", distance: 1 },
          Y: { mode: "hit", distance: 1 },
          Z: { mode: "hit", distance: 1 }
        },
        guards: {
          maxSteps: 100,
          maxCallDepth: 8,
          maxLoopIterations: 100
        }
      });
      throw new Error("Expected unsupported code failure");
    } catch (error) {
      if (!(error instanceof MacroRuntimeError)) {
        throw error;
      }

      expect(error.detail.code).toBe("E_UNSUPPORTED_CODE");
      expect(error.detail.file).toBe("bad.nc");
      expect(error.detail.line).toBe(4);
    }
  });
});
