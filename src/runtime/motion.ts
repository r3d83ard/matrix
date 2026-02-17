import { MacroRuntimeError, SourceRef, ToolpathSegment, Vec3 } from "../types/macro";
import { RuntimeState, updatePosition } from "./state";

export interface MotionCommand {
  motionCode: 0 | 1 | 2 | 3 | 31;
  g53: boolean;
  x?: number;
  y?: number;
  z?: number;
  i?: number;
  j?: number;
  k?: number;
  feed?: number;
}

function unsupported(
  source: SourceRef,
  program: number,
  code: string,
  message: string
): MacroRuntimeError {
  return new MacroRuntimeError({
    code,
    message,
    file: source.file,
    line: source.line,
    program,
    block: source.block
  });
}

function resolveTarget(state: RuntimeState, axisValue: number | undefined, current: number, g53: boolean): number {
  if (axisValue === undefined) {
    return current;
  }

  if (g53) {
    return axisValue;
  }

  if (state.modal.distanceMode === "G90") {
    return axisValue;
  }

  return current + axisValue;
}

function pushSegment(state: RuntimeState, segment: ToolpathSegment): void {
  state.segments.push(segment);
}

function moved(from: Vec3, to: Vec3): boolean {
  return from.x !== to.x || from.y !== to.y || from.z !== to.z;
}

function executeLinearMotion(
  state: RuntimeState,
  source: SourceRef,
  program: number,
  command: MotionCommand
): void {
  const start = state.position;
  const target: Vec3 = {
    x: resolveTarget(state, command.x, start.x, command.g53),
    y: resolveTarget(state, command.y, start.y, command.g53),
    z: resolveTarget(state, command.z, start.z, command.g53)
  };

  if (!moved(start, target)) {
    return;
  }

  const type =
    command.motionCode === 0
      ? command.g53
        ? "machine_rapid"
        : "rapid"
      : "linear";

  pushSegment(state, {
    type,
    from: start,
    to: target,
    feed: command.feed,
    sourceRef: source
  });

  updatePosition(state, target);

  if (command.motionCode === 31) {
    throw unsupported(source, program, "E_UNSUPPORTED_CODE", "Internal error: G31 reached linear handler");
  }
}

function executeArcMotion(
  state: RuntimeState,
  source: SourceRef,
  program: number,
  command: MotionCommand
): void {
  if (command.g53) {
    throw unsupported(source, program, "E_UNSUPPORTED_CODE", "G53 with arc motion is not supported");
  }

  if (state.modal.plane !== "G17") {
    throw unsupported(source, program, "E_UNSUPPORTED_CODE", "Only G17 plane arcs are supported");
  }

  if (command.i === undefined || command.j === undefined) {
    throw unsupported(source, program, "E_UNSUPPORTED_CODE", "G2/G3 requires I and J center offsets");
  }

  const start = state.position;
  const end: Vec3 = {
    x: resolveTarget(state, command.x, start.x, false),
    y: resolveTarget(state, command.y, start.y, false),
    z: resolveTarget(state, command.z, start.z, false)
  };

  if (!moved(start, end)) {
    return;
  }

  const center: Vec3 = {
    x: start.x + command.i,
    y: start.y + command.j,
    z: start.z + (command.k ?? 0)
  };

  pushSegment(state, {
    type: command.motionCode === 2 ? "arc_cw" : "arc_ccw",
    from: start,
    to: end,
    center,
    clockwise: command.motionCode === 2,
    feed: command.feed,
    sourceRef: source
  });

  updatePosition(state, end);
}

function skipVariableIndex(axis: "X" | "Y" | "Z"): number {
  switch (axis) {
    case "X":
      return 5061;
    case "Y":
      return 5062;
    case "Z":
      return 5063;
  }
}

function executeSkipMotion(
  state: RuntimeState,
  source: SourceRef,
  program: number,
  command: MotionCommand
): void {
  if (command.g53) {
    throw unsupported(source, program, "E_UNSUPPORTED_CODE", "G53 with G31 is not supported");
  }

  const activeAxes: Array<{ axis: "X" | "Y" | "Z"; value: number }> = [];
  if (command.x !== undefined) {
    activeAxes.push({ axis: "X", value: command.x });
  }
  if (command.y !== undefined) {
    activeAxes.push({ axis: "Y", value: command.y });
  }
  if (command.z !== undefined) {
    activeAxes.push({ axis: "Z", value: command.z });
  }

  if (activeAxes.length !== 1) {
    throw unsupported(
      source,
      program,
      "E_G31_CONFIG_INVALID",
      "G31 requires exactly one commanded axis in this simulator"
    );
  }

  const [{ axis, value }] = activeAxes;
  const start = state.position;

  const currentValue = axis === "X" ? start.x : axis === "Y" ? start.y : start.z;
  const programmedEnd = resolveTarget(state, value, currentValue, false);
  const travel = programmedEnd - currentValue;
  const direction = Math.sign(travel);
  const distance = Math.abs(travel);

  if (distance === 0) {
    return;
  }

  const rule = state.triggerProfile[axis];
  let actualDistance = distance;
  let didHit = false;

  if (rule.mode === "hit") {
    if (rule.distance < 0 || !Number.isFinite(rule.distance)) {
      throw unsupported(
        source,
        program,
        "E_G31_CONFIG_INVALID",
        `Invalid G31 trigger distance for axis ${axis}`
      );
    }

    if (rule.distance <= distance) {
      actualDistance = rule.distance;
      didHit = true;
    }
  }

  const actualEndValue = currentValue + direction * actualDistance;
  const target: Vec3 = { ...start };

  if (axis === "X") {
    target.x = actualEndValue;
  } else if (axis === "Y") {
    target.y = actualEndValue;
  } else {
    target.z = actualEndValue;
  }

  pushSegment(state, {
    type: "skip",
    from: start,
    to: target,
    feed: command.feed,
    sourceRef: source
  });

  updatePosition(state, target);

  if (didHit) {
    state.globals.set(skipVariableIndex(axis), actualEndValue);
  }
}

export function applyMotionCommand(
  state: RuntimeState,
  source: SourceRef,
  program: number,
  command: MotionCommand
): void {
  if (command.motionCode === 0 || command.motionCode === 1) {
    executeLinearMotion(state, source, program, command);
    return;
  }

  if (command.motionCode === 2 || command.motionCode === 3) {
    executeArcMotion(state, source, program, command);
    return;
  }

  if (command.motionCode === 31) {
    executeSkipMotion(state, source, program, command);
    return;
  }

  throw unsupported(source, program, "E_UNSUPPORTED_CODE", `Unsupported motion G${command.motionCode}`);
}
