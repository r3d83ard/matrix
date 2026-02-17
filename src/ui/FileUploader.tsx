import { useState } from "react";
import { MacroSourceFile } from "../types/macro";

interface FileUploaderProps {
  files: MacroSourceFile[];
  onFilesLoaded(files: MacroSourceFile[]): void;
}

export default function FileUploader({ files, onFilesLoaded }: FileUploaderProps): JSX.Element {
  const [loading, setLoading] = useState(false);

  const handleChange = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const selected = event.target.files;
    if (!selected || selected.length === 0) {
      onFilesLoaded([]);
      return;
    }

    setLoading(true);
    const loaded = await Promise.all(
      Array.from(selected).map(async (file) => ({
        name: file.name,
        content: await file.text()
      }))
    );
    onFilesLoaded(loaded);
    setLoading(false);
  };

  return (
    <section className="panel">
      <h2>Macro Files</h2>
      <label className="input-label" htmlFor="macro-upload">
        Upload one or more macro files
      </label>
      <input id="macro-upload" type="file" multiple accept=".txt,.nc,.min,.mac,.gcode,.cnc" onChange={handleChange} />
      {loading && <p className="muted">Reading files...</p>}
      {!loading && files.length > 0 && (
        <ul className="file-list">
          {files.map((file) => (
            <li key={file.name}>{file.name}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
