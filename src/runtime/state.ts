import {
  G31TriggerProfile,
  ParsedProgram,
  SimulationConfig,
  ToolpathSegment,
  TraceEvent,
  Vec3
} from "../types/macro";

export interface RuntimeModalState {
  distanceMode: "G90" | "G91";
  feedMode: "G94";
  plane: "G17";
  units: "inch" | "mm";
}

export interface CallFrame {
  program: number;
  pc: number;
  locals: Map<number, number>;
}

export interface RuntimeState {
  parsed: ParsedProgram;
  stack: CallFrame[];
  globals: Map<number, number>;
  modal: RuntimeModalState;
  position: Vec3;
  segments: ToolpathSegment[];
  trace: TraceEvent[];
  config: SimulationConfig;
  triggerProfile: G31TriggerProfile;
  loopCounts: Map<string, number>;
  stepCount: number;
  status: "ok" | "fault";
}

const DEFAULT_SYSTEM_VARS: Record<number, number> = {
  510: 2,
  526: 0,
  530: 100,
  532: 25,
  533: 25,
  5021: 0,
  5022: 0,
  5023: 0,
  5061: 0,
  5062: 0,
  5063: 0
};

export function createRuntimeState(params: {
  parsed: ParsedProgram;
  entryProgram: number;
  initialSystemVars: Record<number, number>;
  config: SimulationConfig;
  triggerProfile: G31TriggerProfile;
}): RuntimeState {
  const globals = new Map<number, number>();

  for (const [index, value] of Object.entries(DEFAULT_SYSTEM_VARS)) {
    globals.set(Number(index), value);
  }

  for (const [index, value] of Object.entries(params.initialSystemVars)) {
    globals.set(Number(index), value);
  }

  const position: Vec3 = {
    x: globals.get(5021) ?? 0,
    y: globals.get(5022) ?? 0,
    z: globals.get(5023) ?? 0
  };

  const units = (globals.get(510) ?? 2) === 1 ? "inch" : "mm";

  return {
    parsed: params.parsed,
    stack: [
      {
        program: params.entryProgram,
        pc: 0,
        locals: new Map<number, number>()
      }
    ],
    globals,
    modal: {
      distanceMode: "G90",
      feedMode: "G94",
      plane: "G17",
      units
    },
    position,
    segments: [],
    trace: [],
    config: params.config,
    triggerProfile: params.triggerProfile,
    loopCounts: new Map<string, number>(),
    stepCount: 0,
    status: "ok"
  };
}

export function getVariable(state: RuntimeState, index: number): number {
  if (index >= 1 && index <= 33) {
    const frame = state.stack[state.stack.length - 1];
    return frame.locals.get(index) ?? 0;
  }

  return state.globals.get(index) ?? 0;
}

export function setVariable(state: RuntimeState, index: number, value: number): void {
  if (index >= 1 && index <= 33) {
    const frame = state.stack[state.stack.length - 1];
    frame.locals.set(index, value);
    return;
  }

  state.globals.set(index, value);
}

export function updatePosition(state: RuntimeState, next: Vec3): void {
  state.position = next;
  state.globals.set(5021, next.x);
  state.globals.set(5022, next.y);
  state.globals.set(5023, next.z);
}

export function exportVariables(state: RuntimeState): Record<number, number> {
  const output: Record<number, number> = {};
  for (const [index, value] of state.globals.entries()) {
    output[index] = value;
  }
  return output;
}
