import { MacroRuntimeError, SourceRef } from "../types/macro";
import { RuntimeState } from "./state";

export function assertStepBudget(state: RuntimeState, source: SourceRef, program: number): void {
  if (state.stepCount >= state.config.maxSteps) {
    throw new MacroRuntimeError({
      code: "E_GUARD_STEP_LIMIT",
      message: `Step limit exceeded (${state.config.maxSteps})`,
      file: source.file,
      line: source.line,
      program,
      block: source.block
    });
  }
}

export function assertCallDepth(state: RuntimeState, source: SourceRef, program: number): void {
  if (state.stack.length >= state.config.maxCallDepth) {
    throw new MacroRuntimeError({
      code: "E_GUARD_CALL_DEPTH",
      message: `Call depth limit exceeded (${state.config.maxCallDepth})`,
      file: source.file,
      line: source.line,
      program,
      block: source.block
    });
  }
}

export function bumpLoopCounter(
  state: RuntimeState,
  loopKey: string,
  source: SourceRef,
  program: number
): void {
  const nextCount = (state.loopCounts.get(loopKey) ?? 0) + 1;
  state.loopCounts.set(loopKey, nextCount);

  if (nextCount > state.config.maxLoopIterations) {
    throw new MacroRuntimeError({
      code: "E_GUARD_LOOP_LIMIT",
      message: `Loop iteration limit exceeded (${state.config.maxLoopIterations})`,
      file: source.file,
      line: source.line,
      program,
      block: source.block
    });
  }
}
