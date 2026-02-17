import { evaluateCondition, evaluateExpression } from "../parser/expression";
import { parseMacroFiles } from "../parser/parser";
import {
  BlockNode,
  MacroRuntimeError,
  ParsedProgram,
  SimulationConfig,
  SimulationInputs,
  SimulationResult,
  SourceRef
} from "../types/macro";
import { applyMotionCommand } from "./motion";
import { assertCallDepth, assertStepBudget, bumpLoopCounter } from "./guards";
import { createRuntimeState, exportVariables, getVariable, setVariable } from "./state";

const G65_ARG_MAP: Record<string, number> = {
  A: 1,
  B: 2,
  C: 3,
  I: 4,
  J: 5,
  K: 6,
  D: 7,
  E: 8,
  F: 9,
  H: 11,
  Q: 17,
  R: 18,
  S: 19,
  T: 20,
  U: 21,
  V: 22,
  W: 23,
  X: 24,
  Y: 25,
  Z: 26
};

function runtimeError(code: string, message: string, source: SourceRef, program: number): never {
  throw new MacroRuntimeError({
    code,
    message,
    file: source.file,
    line: source.line,
    program,
    block: source.block
  });
}

function evalExpression(expr: string, state: ReturnType<typeof createRuntimeState>): number {
  return evaluateExpression(expr, {
    getVariable(index) {
      return getVariable(state, index);
    }
  });
}

function evalCondition(expr: string, state: ReturnType<typeof createRuntimeState>): boolean {
  return evaluateCondition(expr, {
    getVariable(index) {
      return getVariable(state, index);
    }
  });
}

function resolveLabel(block: BlockNode, programNode: ParsedProgram["programs"][number], label: number): number {
  const index = programNode.labels[label];
  if (index === undefined) {
    runtimeError(
      "E_LABEL_NOT_FOUND",
      `Label N${label} does not exist in O${programNode.programNumber}`,
      block.source,
      programNode.programNumber
    );
  }
  return index;
}

function executeWordsBlock(
  state: ReturnType<typeof createRuntimeState>,
  block: Extract<BlockNode, { kind: "words" }>,
  programNode: ParsedProgram["programs"][number]
): void {
  const frame = state.stack[state.stack.length - 1];
  const addresses: Record<string, number> = {};
  const gCodes: number[] = [];
  const mCodes: number[] = [];

  for (const word of block.words) {
    const value = evalExpression(word.raw, state);
    if (word.letter === "G") {
      gCodes.push(Math.trunc(value));
      continue;
    }

    if (word.letter === "M") {
      mCodes.push(Math.trunc(value));
      continue;
    }

    addresses[word.letter] = value;
  }

  let hasG65 = false;
  let g53 = false;
  let motionCode: 0 | 1 | 2 | 3 | 31 | undefined;

  for (const code of gCodes) {
    switch (code) {
      case 0:
      case 1:
      case 2:
      case 3:
      case 31:
        motionCode = code;
        break;
      case 17:
        state.modal.plane = "G17";
        break;
      case 18:
      case 19:
        runtimeError(
          "E_UNSUPPORTED_CODE",
          `Unsupported plane mode G${code}; only G17 is supported`,
          block.source,
          programNode.programNumber
        );
        break;
      case 20:
        state.modal.units = "inch";
        state.globals.set(510, 1);
        break;
      case 21:
        state.modal.units = "mm";
        state.globals.set(510, 2);
        break;
      case 53:
        g53 = true;
        break;
      case 65:
        hasG65 = true;
        break;
      case 90:
        state.modal.distanceMode = "G90";
        break;
      case 91:
        state.modal.distanceMode = "G91";
        break;
      case 94:
        state.modal.feedMode = "G94";
        break;
      default:
        runtimeError(
          "E_UNSUPPORTED_CODE",
          `Unsupported G code G${code}`,
          block.source,
          programNode.programNumber
        );
    }
  }

  let hasM99 = false;

  for (const code of mCodes) {
    switch (code) {
      case 19:
        break;
      case 99:
        hasM99 = true;
        break;
      default:
        runtimeError(
          "E_UNSUPPORTED_CODE",
          `Unsupported M code M${code}`,
          block.source,
          programNode.programNumber
        );
    }
  }

  if (hasG65) {
    const pValue = addresses.P;
    if (pValue === undefined) {
      runtimeError(
        "E_PARSE",
        "G65 requires a P address",
        block.source,
        programNode.programNumber
      );
    }

    const targetProgram = Math.trunc(pValue);
    const target = state.parsed.programs[targetProgram];
    if (!target) {
      runtimeError(
        "E_CALL_TARGET_NOT_FOUND",
        `Called program O${targetProgram} from G65 does not exist`,
        block.source,
        programNode.programNumber
      );
    }

    assertCallDepth(state, block.source, programNode.programNumber);

    const locals = new Map<number, number>();
    for (const [letter, value] of Object.entries(addresses)) {
      const mappedIndex = G65_ARG_MAP[letter];
      if (!mappedIndex) {
        continue;
      }
      locals.set(mappedIndex, value);
    }

    // O9802 is treated as the alarm macro in this simulator.
    if (targetProgram === 9802) {
      state.status = "fault";
    }

    frame.pc += 1;
    state.stack.push({
      program: targetProgram,
      pc: 0,
      locals
    });
    return;
  }

  if (motionCode !== undefined) {
    applyMotionCommand(state, block.source, programNode.programNumber, {
      motionCode,
      g53,
      x: addresses.X,
      y: addresses.Y,
      z: addresses.Z,
      i: addresses.I,
      j: addresses.J,
      k: addresses.K,
      feed: addresses.F
    });
  }

  if (hasM99) {
    if (state.stack.length === 1) {
      state.stack.pop();
      return;
    }

    state.stack.pop();
    return;
  }

  frame.pc += 1;
}

function executeBlock(
  state: ReturnType<typeof createRuntimeState>,
  block: BlockNode,
  programNode: ParsedProgram["programs"][number]
): void {
  const frame = state.stack[state.stack.length - 1];

  switch (block.kind) {
    case "assignment": {
      const value = evalExpression(block.expression, state);
      setVariable(state, block.variable, value);
      frame.pc += 1;
      return;
    }
    case "ifGoto": {
      if (evalCondition(block.condition, state)) {
        frame.pc = resolveLabel(block, programNode, block.targetLabel);
      } else {
        frame.pc += 1;
      }
      return;
    }
    case "goto": {
      frame.pc = resolveLabel(block, programNode, block.targetLabel);
      return;
    }
    case "while": {
      const endIndex = programNode.whileMap[frame.pc];
      if (endIndex === undefined) {
        runtimeError(
          "E_PARSE",
          `Internal loop mapping missing for DO${block.doId}`,
          block.source,
          programNode.programNumber
        );
      }

      if (evalCondition(block.condition, state)) {
        frame.pc += 1;
      } else {
        frame.pc = endIndex + 1;
      }
      return;
    }
    case "end": {
      const whileIndex = programNode.endMap[frame.pc];
      if (whileIndex === undefined) {
        runtimeError(
          "E_PARSE",
          `Internal loop mapping missing for END${block.doId}`,
          block.source,
          programNode.programNumber
        );
      }
      bumpLoopCounter(state, `${programNode.programNumber}:${whileIndex}`, block.source, programNode.programNumber);
      frame.pc = whileIndex;
      return;
    }
    case "words":
      executeWordsBlock(state, block, programNode);
      return;
  }
}

function executeParsedProgram(params: {
  parsed: ParsedProgram;
  entryProgram: number;
  initialSystemVars: Record<number, number>;
  config: SimulationConfig;
  triggerProfile: SimulationInputs["g31TriggerProfile"];
}): SimulationResult {
  if (!params.parsed.programs[params.entryProgram]) {
    throw new MacroRuntimeError({
      code: "E_PARSE",
      message: `Entry program O${params.entryProgram} not found`,
      file: "<input>",
      line: 0,
      program: params.entryProgram
    });
  }

  const state = createRuntimeState({
    parsed: params.parsed,
    entryProgram: params.entryProgram,
    initialSystemVars: params.initialSystemVars,
    config: params.config,
    triggerProfile: params.triggerProfile
  });

  while (state.stack.length > 0) {
    const frame = state.stack[state.stack.length - 1];
    const programNode = state.parsed.programs[frame.program];
    if (!programNode) {
      throw new MacroRuntimeError({
        code: "E_PARSE",
        message: `Frame references unknown program O${frame.program}`,
        file: "<runtime>",
        line: 0,
        program: frame.program
      });
    }

    if (frame.pc >= programNode.blocks.length) {
      state.stack.pop();
      continue;
    }

    const block = programNode.blocks[frame.pc];
    assertStepBudget(state, block.source, programNode.programNumber);

    state.stepCount += 1;
    state.trace.push({
      step: state.stepCount,
      program: programNode.programNumber,
      line: block.source.line,
      file: block.source.file,
      callDepth: state.stack.length,
      block: block.source.block,
      position: { ...state.position }
    });

    executeBlock(state, block, programNode);
  }

  return {
    segments: state.segments,
    trace: state.trace,
    finalVars: exportVariables(state),
    status: state.status,
    finalState: {
      position: state.position,
      modal: { ...state.modal }
    }
  };
}

export function simulateMacro(inputs: SimulationInputs): { parsed: ParsedProgram; result: SimulationResult } {
  const parsed = parseMacroFiles(inputs.files);
  const config: SimulationConfig = {
    maxSteps: inputs.guards.maxSteps,
    maxCallDepth: inputs.guards.maxCallDepth,
    maxLoopIterations: inputs.guards.maxLoopIterations,
    arcChordTolerance: 0.05
  };

  const result = executeParsedProgram({
    parsed,
    entryProgram: inputs.entryProgram,
    initialSystemVars: inputs.initialSystemVars,
    config,
    triggerProfile: inputs.g31TriggerProfile
  });

  return { parsed, result };
}
