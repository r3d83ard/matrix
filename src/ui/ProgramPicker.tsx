interface ProgramPickerProps {
  programs: number[];
  value: number | null;
  onChange(value: number): void;
}

export default function ProgramPicker({ programs, value, onChange }: ProgramPickerProps): JSX.Element {
  return (
    <section className="panel">
      <h2>Entry Program</h2>
      <label className="input-label" htmlFor="entry-program">
        Select starting O program
      </label>
      <select
        id="entry-program"
        value={value ?? ""}
        onChange={(event) => onChange(Number(event.target.value))}
        disabled={programs.length === 0}
      >
        {programs.length === 0 && <option value="">No programs loaded</option>}
        {programs.map((program) => (
          <option key={program} value={program}>
            O{program}
          </option>
        ))}
      </select>
    </section>
  );
}
