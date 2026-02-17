export type Axis = "X" | "Y" | "Z";

export type SegmentType =
  | "rapid"
  | "linear"
  | "arc_cw"
  | "arc_ccw"
  | "skip"
  | "machine_rapid";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SourceRef {
  file: string;
  line: number;
  block: string;
}

export interface MacroSourceFile {
  name: string;
  content: string;
}

export interface ProgramNode {
  programNumber: number;
  sourceFile: string;
  blocks: BlockNode[];
  labels: Record<number, number>;
  whileMap: Record<number, number>;
  endMap: Record<number, number>;
}

export interface ParsedProgram {
  programs: Record<number, ProgramNode>;
  entryCandidates: number[];
}

export interface AddressWord {
  letter: string;
  raw: string;
}

export type BlockNode =
  | {
      kind: "assignment";
      source: SourceRef;
      label?: number;
      variable: number;
      expression: string;
    }
  | {
      kind: "ifGoto";
      source: SourceRef;
      label?: number;
      condition: string;
      targetLabel: number;
    }
  | {
      kind: "goto";
      source: SourceRef;
      label?: number;
      targetLabel: number;
    }
  | {
      kind: "while";
      source: SourceRef;
      label?: number;
      doId: number;
      condition: string;
    }
  | {
      kind: "end";
      source: SourceRef;
      label?: number;
      doId: number;
    }
  | {
      kind: "words";
      source: SourceRef;
      label?: number;
      words: AddressWord[];
    };

export interface TriggerHitRule {
  mode: "hit";
  distance: number;
}

export interface TriggerNoRule {
  mode: "no_trigger";
}

export type TriggerRule = TriggerHitRule | TriggerNoRule;

export interface G31TriggerProfile {
  X: TriggerRule;
  Y: TriggerRule;
  Z: TriggerRule;
}

export interface SimulationConfig {
  maxSteps: number;
  maxCallDepth: number;
  maxLoopIterations: number;
  arcChordTolerance: number;
}

export interface SimulationInputs {
  files: MacroSourceFile[];
  entryProgram: number;
  initialSystemVars: Record<number, number>;
  g31TriggerProfile: G31TriggerProfile;
  guards: Pick<SimulationConfig, "maxSteps" | "maxCallDepth" | "maxLoopIterations">;
}

export interface ToolpathSegment {
  type: SegmentType;
  from: Vec3;
  to: Vec3;
  center?: Vec3;
  clockwise?: boolean;
  feed?: number;
  sourceRef: SourceRef;
}

export interface TraceEvent {
  step: number;
  program: number;
  line: number;
  file: string;
  callDepth: number;
  block: string;
  position: Vec3;
}

export interface RuntimeSnapshot {
  position: Vec3;
  modal: {
    distanceMode: "G90" | "G91";
    feedMode: "G94";
    plane: "G17";
    units: "inch" | "mm";
  };
}

export interface SimulationResult {
  segments: ToolpathSegment[];
  trace: TraceEvent[];
  finalVars: Record<number, number>;
  status: "ok" | "fault";
  finalState: RuntimeSnapshot;
}

export interface SimulationError {
  code: string;
  message: string;
  file: string;
  line: number;
  program?: number;
  block?: string;
}

export class MacroRuntimeError extends Error {
  public readonly detail: SimulationError;

  constructor(detail: SimulationError) {
    super(detail.message);
    this.name = "MacroRuntimeError";
    this.detail = detail;
  }
}
