import {
  BlockNode,
  MacroRuntimeError,
  MacroSourceFile,
  ParsedProgram,
  ProgramNode,
  SourceRef
} from "../types/macro";
import { extractLabelAndBody, parseAddressWords, stripInlineComments } from "./lexer";

function parseError(message: string, source: SourceRef, program?: number): never {
  throw new MacroRuntimeError({
    code: "E_PARSE",
    message,
    file: source.file,
    line: source.line,
    program,
    block: source.block
  });
}

function parseBlock(body: string, source: SourceRef, label?: number): BlockNode {
  if (!body.trim()) {
    return {
      kind: "words",
      source,
      label,
      words: []
    };
  }

  const assignmentMatch = body.match(/^#\s*(\d+)\s*=\s*(.+)$/i);
  if (assignmentMatch) {
    return {
      kind: "assignment",
      source,
      label,
      variable: Number(assignmentMatch[1]),
      expression: assignmentMatch[2].trim()
    };
  }

  const ifGotoMatch = body.match(/^IF\s*\[(.+)\]\s*GOTO\s*(\d+)$/i);
  if (ifGotoMatch) {
    return {
      kind: "ifGoto",
      source,
      label,
      condition: ifGotoMatch[1].trim(),
      targetLabel: Number(ifGotoMatch[2])
    };
  }

  const gotoMatch = body.match(/^GOTO\s*(\d+)$/i);
  if (gotoMatch) {
    return {
      kind: "goto",
      source,
      label,
      targetLabel: Number(gotoMatch[1])
    };
  }

  const whileMatch = body.match(/^WHILE\s*\[(.+)\]\s*DO\s*(\d+)$/i);
  if (whileMatch) {
    return {
      kind: "while",
      source,
      label,
      condition: whileMatch[1].trim(),
      doId: Number(whileMatch[2])
    };
  }

  const endMatch = body.match(/^END\s*(\d+)$/i);
  if (endMatch) {
    return {
      kind: "end",
      source,
      label,
      doId: Number(endMatch[1])
    };
  }

  return {
    kind: "words",
    source,
    label,
    words: parseAddressWords(body)
  };
}

function computeLoopMaps(program: ProgramNode): void {
  const stack: Array<{ doId: number; index: number }> = [];

  for (let i = 0; i < program.blocks.length; i += 1) {
    const block = program.blocks[i];

    if (block.kind === "while") {
      stack.push({ doId: block.doId, index: i });
      continue;
    }

    if (block.kind !== "end") {
      continue;
    }

    const entry = stack.pop();
    if (!entry || entry.doId !== block.doId) {
      parseError(
        `Mismatched END${block.doId}: WHILE/END nesting is invalid`,
        block.source,
        program.programNumber
      );
    }

    program.whileMap[entry.index] = i;
    program.endMap[i] = entry.index;
  }

  if (stack.length > 0) {
    const dangling = stack[stack.length - 1];
    const block = program.blocks[dangling.index];
    parseError(
      `Missing END${dangling.doId} for WHILE DO${dangling.doId}`,
      block.source,
      program.programNumber
    );
  }
}

export function parseMacroFiles(files: MacroSourceFile[]): ParsedProgram {
  const programs: Record<number, ProgramNode> = {};
  const entries: number[] = [];

  for (const file of files) {
    const lines = file.content.replace(/\r\n?/g, "\n").split("\n");
    let currentProgram: ProgramNode | undefined;

    for (let index = 0; index < lines.length; index += 1) {
      const rawLine = lines[index];
      const withoutComments = stripInlineComments(rawLine).trim();

      if (!withoutComments || withoutComments === "%") {
        continue;
      }

      const programMatch = withoutComments.match(/^O(\d+)\b/i);
      if (programMatch) {
        const programNumber = Number(programMatch[1]);
        if (programs[programNumber]) {
          parseError(
            `Duplicate O program ${programNumber}`,
            {
              file: file.name,
              line: index + 1,
              block: rawLine.trim()
            },
            programNumber
          );
        }

        currentProgram = {
          programNumber,
          sourceFile: file.name,
          blocks: [],
          labels: {},
          whileMap: {},
          endMap: {}
        };
        programs[programNumber] = currentProgram;
        entries.push(programNumber);
        continue;
      }

      if (!currentProgram) {
        parseError(
          "Found macro block before any O program declaration",
          {
            file: file.name,
            line: index + 1,
            block: rawLine.trim()
          }
        );
      }

      const { label, body } = extractLabelAndBody(withoutComments);
      const source: SourceRef = {
        file: file.name,
        line: index + 1,
        block: rawLine.trim()
      };

      const block = parseBlock(body, source, label);
      const blockIndex = currentProgram.blocks.length;
      currentProgram.blocks.push(block);

      if (label !== undefined) {
        if (currentProgram.labels[label] !== undefined) {
          parseError(
            `Duplicate label N${label} in O${currentProgram.programNumber}`,
            source,
            currentProgram.programNumber
          );
        }
        currentProgram.labels[label] = blockIndex;
      }
    }
  }

  if (entries.length === 0) {
    throw new MacroRuntimeError({
      code: "E_PARSE",
      message: "No O programs found in uploaded files",
      file: "<input>",
      line: 0
    });
  }

  for (const program of Object.values(programs)) {
    computeLoopMaps(program);
  }

  return {
    programs,
    entryCandidates: entries.sort((a, b) => a - b)
  };
}
