import { TraceEvent } from "../types/macro";
import { formatTraceLocation } from "../utils/sourceMap";

interface TracePanelProps {
  trace: TraceEvent[];
}

export default function TracePanel({ trace }: TracePanelProps): JSX.Element {
  return (
    <section className="panel trace-panel">
      <h2>Execution Trace</h2>
      <p className="muted">Executed blocks: {trace.length}</p>
      <div className="trace-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Step</th>
              <th>Location</th>
              <th>Depth</th>
              <th>Block</th>
            </tr>
          </thead>
          <tbody>
            {trace.slice(-500).map((event) => (
              <tr key={`${event.step}-${event.file}-${event.line}`}>
                <td>{event.step}</td>
                <td>{formatTraceLocation(event)}</td>
                <td>{event.callDepth}</td>
                <td className="mono">{event.block}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
