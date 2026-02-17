import { AddressWord } from "../types/macro";

export function stripInlineComments(line: string): string {
  let output = "";
  let depth = 0;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === "(") {
      depth += 1;
      continue;
    }

    if (char === ")") {
      if (depth > 0) {
        depth -= 1;
      }
      continue;
    }

    if (depth === 0) {
      output += char;
    }
  }

  return output;
}

export function extractLabelAndBody(rawLine: string): { label?: number; body: string } {
  const trimmed = rawLine.trim();
  const match = trimmed.match(/^N(\d+)\b\s*(.*)$/i);
  if (!match) {
    return { body: trimmed };
  }

  return {
    label: Number(match[1]),
    body: match[2]?.trim() ?? ""
  };
}

function parseWordRun(run: string): AddressWord[] {
  const words: AddressWord[] = [];
  let i = 0;

  while (i < run.length) {
    const letter = run[i];
    if (!/[A-Za-z]/.test(letter)) {
      throw new Error(`Unexpected token '${letter}' while parsing words: ${run}`);
    }

    i += 1;
    const start = i;
    let bracketDepth = 0;

    while (i < run.length) {
      const char = run[i];
      if (char === "[") {
        bracketDepth += 1;
        i += 1;
        continue;
      }

      if (char === "]") {
        bracketDepth = Math.max(0, bracketDepth - 1);
        i += 1;
        continue;
      }

      if (bracketDepth === 0 && /[A-Za-z]/.test(char)) {
        break;
      }

      i += 1;
    }

    const value = run.slice(start, i).trim();
    if (!value) {
      throw new Error(`Missing value for address '${letter}' in '${run}'`);
    }

    words.push({
      letter: letter.toUpperCase(),
      raw: value
    });
  }

  return words;
}

export function parseAddressWords(body: string): AddressWord[] {
  const trimmed = body.trim();
  if (!trimmed) {
    return [];
  }

  const parts = trimmed.split(/\s+/).filter(Boolean);
  const words: AddressWord[] = [];

  for (const part of parts) {
    words.push(...parseWordRun(part));
  }

  return words;
}
