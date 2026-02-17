import { useMemo, useState } from "react";
import { parseMacroFiles } from "./parser/parser";
import { simulateMacro } from "./runtime/executor";
import {
  G31TriggerProfile,
  MacroRuntimeError,
  MacroSourceFile,
  SimulationError,
  ToolpathSegment,
  TraceEvent
} from "./types/macro";
import ErrorPanel from "./ui/ErrorPanel";
import FileUploader from "./ui/FileUploader";
import ProgramPicker from "./ui/ProgramPicker";
import ToolpathViewport from "./ui/ToolpathViewport";
import TracePanel from "./ui/TracePanel";

interface TriggerForm {
  mode: "hit" | "no_trigger";
  distance: string;
}

const DEFAULT_VARS = {
  x: "0",
  y: "0",
  z: "0",
  v510: "2",
  v526: "0",
  v530: "100",
  v532: "25",
  v533: "25"
};

const DEFAULT_GUARDS = {
  maxSteps: "200000",
  maxCallDepth: "32",
  maxLoopIterations: "50000"
};

function asNumber(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toError(error: unknown): SimulationError {
  if (error instanceof MacroRuntimeError) {
    return error.detail;
  }

  return {
    code: "E_UNKNOWN",
    message: error instanceof Error ? error.message : "Unexpected failure",
    file: "<runtime>",
    line: 0
  };
}

export default function App(): JSX.Element {
  const [files, setFiles] = useState<MacroSourceFile[]>([]);
  const [entryPrograms, setEntryPrograms] = useState<number[]>([]);
  const [entryProgram, setEntryProgram] = useState<number | null>(null);

  const [initialVars, setInitialVars] = useState(DEFAULT_VARS);
  const [guards, setGuards] = useState(DEFAULT_GUARDS);

  const [triggerX, setTriggerX] = useState<TriggerForm>({ mode: "hit", distance: "5" });
  const [triggerY, setTriggerY] = useState<TriggerForm>({ mode: "hit", distance: "5" });
  const [triggerZ, setTriggerZ] = useState<TriggerForm>({ mode: "hit", distance: "5" });

  const [segments, setSegments] = useState<ToolpathSegment[]>([]);
  const [trace, setTrace] = useState<TraceEvent[]>([]);
  const [finalVars, setFinalVars] = useState<Record<number, number>>({});

  const [error, setError] = useState<SimulationError | null>(null);

  const statusVars = useMemo(
    () => [5021, 5022, 5023, 5061, 5062, 5063, 584, 585],
    []
  );

  const handleFilesLoaded = (loaded: MacroSourceFile[]): void => {
    setFiles(loaded);
    setError(null);
    setSegments([]);
    setTrace([]);
    setFinalVars({});

    if (loaded.length === 0) {
      setEntryPrograms([]);
      setEntryProgram(null);
      return;
    }

    try {
      const parsed = parseMacroFiles(loaded);
      setEntryPrograms(parsed.entryCandidates);
      setEntryProgram(parsed.entryCandidates[0] ?? null);
    } catch (err) {
      setEntryPrograms([]);
      setEntryProgram(null);
      setError(toError(err));
    }
  };

  const buildTriggerProfile = (): G31TriggerProfile => {
    const build = (form: TriggerForm) => {
      if (form.mode === "no_trigger") {
        return { mode: "no_trigger" as const };
      }

      return {
        mode: "hit" as const,
        distance: asNumber(form.distance, 0)
      };
    };

    return {
      X: build(triggerX),
      Y: build(triggerY),
      Z: build(triggerZ)
    };
  };

  const runSimulation = (): void => {
    if (!entryProgram) {
      setError({
        code: "E_PARSE",
        message: "Select an entry O program",
        file: "<ui>",
        line: 0
      });
      return;
    }

    try {
      setError(null);
      const { result } = simulateMacro({
        files,
        entryProgram,
        initialSystemVars: {
          5021: asNumber(initialVars.x, 0),
          5022: asNumber(initialVars.y, 0),
          5023: asNumber(initialVars.z, 0),
          510: asNumber(initialVars.v510, 2),
          526: asNumber(initialVars.v526, 0),
          530: asNumber(initialVars.v530, 100),
          532: asNumber(initialVars.v532, 25),
          533: asNumber(initialVars.v533, 25)
        },
        g31TriggerProfile: buildTriggerProfile(),
        guards: {
          maxSteps: Math.max(1, Math.trunc(asNumber(guards.maxSteps, 200000))),
          maxCallDepth: Math.max(1, Math.trunc(asNumber(guards.maxCallDepth, 32))),
          maxLoopIterations: Math.max(1, Math.trunc(asNumber(guards.maxLoopIterations, 50000)))
        }
      });

      setSegments(result.segments);
      setTrace(result.trace);
      setFinalVars(result.finalVars);
    } catch (err) {
      setError(toError(err));
      setSegments([]);
      setTrace([]);
      setFinalVars({});
    }
  };

  return (
    <div className="app-shell">
      <header>
        <p className="eyebrow">Fanuc OI-MF Macro B</p>
        <h1>Toolpath Simulator</h1>
      </header>

      <main className="layout-grid">
        <div className="left-column">
          <FileUploader files={files} onFilesLoaded={handleFilesLoaded} />
          <ProgramPicker programs={entryPrograms} value={entryProgram} onChange={setEntryProgram} />

          <section className="panel">
            <h2>Machine / Probe Setup</h2>
            <div className="form-grid">
              <label>
                X (#5021)
                <input
                  value={initialVars.x}
                  onChange={(event) => setInitialVars((prev) => ({ ...prev, x: event.target.value }))}
                />
              </label>
              <label>
                Y (#5022)
                <input
                  value={initialVars.y}
                  onChange={(event) => setInitialVars((prev) => ({ ...prev, y: event.target.value }))}
                />
              </label>
              <label>
                Z (#5023)
                <input
                  value={initialVars.z}
                  onChange={(event) => setInitialVars((prev) => ({ ...prev, z: event.target.value }))}
                />
              </label>
              <label>
                Units #510 (1=in,2=mm)
                <input
                  value={initialVars.v510}
                  onChange={(event) => setInitialVars((prev) => ({ ...prev, v510: event.target.value }))}
                />
              </label>
              <label>
                Safe Z #526
                <input
                  value={initialVars.v526}
                  onChange={(event) => setInitialVars((prev) => ({ ...prev, v526: event.target.value }))}
                />
              </label>
              <label>
                Default feed #530
                <input
                  value={initialVars.v530}
                  onChange={(event) => setInitialVars((prev) => ({ ...prev, v530: event.target.value }))}
                />
              </label>
              <label>
                Max probe stroke #532
                <input
                  value={initialVars.v532}
                  onChange={(event) => setInitialVars((prev) => ({ ...prev, v532: event.target.value }))}
                />
              </label>
              <label>
                Max toolsetter stroke #533
                <input
                  value={initialVars.v533}
                  onChange={(event) => setInitialVars((prev) => ({ ...prev, v533: event.target.value }))}
                />
              </label>
            </div>
          </section>

          <section className="panel">
            <h2>G31 Trigger Profile</h2>
            <div className="form-grid">
              {[{ axis: "X", form: triggerX, setForm: setTriggerX }, { axis: "Y", form: triggerY, setForm: setTriggerY }, { axis: "Z", form: triggerZ, setForm: setTriggerZ }].map(
                ({ axis, form, setForm }) => (
                  <div key={axis} className="trigger-row">
                    <label>
                      {axis} Mode
                      <select
                        value={form.mode}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            mode: event.target.value as TriggerForm["mode"]
                          }))
                        }
                      >
                        <option value="hit">Hit at distance</option>
                        <option value="no_trigger">No trigger</option>
                      </select>
                    </label>
                    <label>
                      {axis} Distance
                      <input
                        value={form.distance}
                        onChange={(event) => setForm((prev) => ({ ...prev, distance: event.target.value }))}
                        disabled={form.mode === "no_trigger"}
                      />
                    </label>
                  </div>
                )
              )}
            </div>
          </section>

          <section className="panel">
            <h2>Guardrails</h2>
            <div className="form-grid">
              <label>
                Max steps
                <input
                  value={guards.maxSteps}
                  onChange={(event) => setGuards((prev) => ({ ...prev, maxSteps: event.target.value }))}
                />
              </label>
              <label>
                Max call depth
                <input
                  value={guards.maxCallDepth}
                  onChange={(event) => setGuards((prev) => ({ ...prev, maxCallDepth: event.target.value }))}
                />
              </label>
              <label>
                Max loop iterations
                <input
                  value={guards.maxLoopIterations}
                  onChange={(event) =>
                    setGuards((prev) => ({ ...prev, maxLoopIterations: event.target.value }))
                  }
                />
              </label>
            </div>
            <button className="run-button" onClick={runSimulation} disabled={files.length === 0 || !entryProgram}>
              Run Simulation
            </button>
          </section>

          <ErrorPanel error={error} />

          <section className="panel">
            <h2>Key Variables</h2>
            <div className="var-grid">
              {statusVars.map((index) => (
                <div key={index} className="var-card">
                  <span className="mono">#{index}</span>
                  <strong>{finalVars[index] ?? 0}</strong>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="right-column">
          <ToolpathViewport segments={segments} />
          <TracePanel trace={trace} />
        </div>
      </main>
    </div>
  );
}
