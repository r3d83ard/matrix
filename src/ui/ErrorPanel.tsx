import { SimulationError } from "../types/macro";
import { formatErrorLocation } from "../utils/sourceMap";

interface ErrorPanelProps {
  error: SimulationError | null;
}

export default function ErrorPanel({ error }: ErrorPanelProps): JSX.Element {
  return (
    <section className="panel">
      <h2>Errors</h2>
      {!error && <p className="muted">No errors</p>}
      {error && (
        <div className="error-box">
          <p>
            <strong>{error.code}</strong>
          </p>
          <p>{error.message}</p>
          <p className="mono">{formatErrorLocation(error)}</p>
          {error.block && <p className="mono">{error.block}</p>}
        </div>
      )}
    </section>
  );
}
