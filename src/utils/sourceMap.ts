import { SimulationError, TraceEvent } from "../types/macro";

export function formatTraceLocation(event: TraceEvent): string {
  return `${event.file}:${event.line} (O${event.program})`;
}

export function formatErrorLocation(error: SimulationError): string {
  const program = error.program !== undefined ? ` O${error.program}` : "";
  return `${error.file}:${error.line}${program}`;
}
