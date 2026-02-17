export interface ExpressionContext {
  getVariable(index: number): number;
}

type Token =
  | { type: "number"; value: number }
  | { type: "identifier"; value: string }
  | { type: "hash" }
  | { type: "plus" }
  | { type: "minus" }
  | { type: "star" }
  | { type: "slash" }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "lbrack" }
  | { type: "rbrack" };

const COMPARATORS = new Set(["LT", "LE", "GT", "GE", "EQ", "NE"]);

function isDigit(char: string): boolean {
  return char >= "0" && char <= "9";
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const char = input[i];

    if (char === " " || char === "\t") {
      i += 1;
      continue;
    }

    if (char === "+") {
      tokens.push({ type: "plus" });
      i += 1;
      continue;
    }

    if (char === "-") {
      tokens.push({ type: "minus" });
      i += 1;
      continue;
    }

    if (char === "*") {
      tokens.push({ type: "star" });
      i += 1;
      continue;
    }

    if (char === "/") {
      tokens.push({ type: "slash" });
      i += 1;
      continue;
    }

    if (char === "(") {
      tokens.push({ type: "lparen" });
      i += 1;
      continue;
    }

    if (char === ")") {
      tokens.push({ type: "rparen" });
      i += 1;
      continue;
    }

    if (char === "[") {
      tokens.push({ type: "lbrack" });
      i += 1;
      continue;
    }

    if (char === "]") {
      tokens.push({ type: "rbrack" });
      i += 1;
      continue;
    }

    if (char === "#") {
      tokens.push({ type: "hash" });
      i += 1;
      continue;
    }

    if (isDigit(char) || char === ".") {
      let j = i + 1;
      while (j < input.length) {
        const c = input[j];
        if (!isDigit(c) && c !== ".") {
          break;
        }
        j += 1;
      }
      const value = Number(input.slice(i, j));
      if (!Number.isFinite(value)) {
        throw new Error(`Invalid number in expression: ${input.slice(i, j)}`);
      }
      tokens.push({ type: "number", value });
      i = j;
      continue;
    }

    if ((char >= "A" && char <= "Z") || (char >= "a" && char <= "z") || char === "_") {
      let j = i + 1;
      while (j < input.length) {
        const c = input[j];
        const isAlpha = (c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || c === "_";
        const isNum = c >= "0" && c <= "9";
        if (!isAlpha && !isNum) {
          break;
        }
        j += 1;
      }
      tokens.push({ type: "identifier", value: input.slice(i, j).toUpperCase() });
      i = j;
      continue;
    }

    throw new Error(`Unexpected token '${char}' in expression '${input}'`);
  }

  return tokens;
}

class Parser {
  private readonly tokens: Token[];
  private readonly context: ExpressionContext;
  private index = 0;

  constructor(tokens: Token[], context: ExpressionContext) {
    this.tokens = tokens;
    this.context = context;
  }

  parse(): number {
    const value = this.parseOr();
    if (this.peek() !== undefined) {
      throw new Error("Unexpected trailing tokens in expression");
    }
    return value;
  }

  private parseOr(): number {
    let left = this.parseAnd();

    while (this.matchIdentifier("OR") || this.matchIdentifier("XOR")) {
      const operator = (this.tokens[this.index - 1] as { type: "identifier"; value: string }).value;
      const right = this.parseAnd();

      if (operator === "OR") {
        left = this.toBool(left) || this.toBool(right) ? 1 : 0;
      } else {
        left = this.toBool(left) !== this.toBool(right) ? 1 : 0;
      }
    }

    return left;
  }

  private parseAnd(): number {
    let left = this.parseComparison();

    while (this.matchIdentifier("AND")) {
      const right = this.parseComparison();
      left = this.toBool(left) && this.toBool(right) ? 1 : 0;
    }

    return left;
  }

  private parseComparison(): number {
    let left = this.parseAdditive();

    while (true) {
      const token = this.peek();
      if (token?.type !== "identifier" || !COMPARATORS.has(token.value)) {
        break;
      }
      this.index += 1;
      const right = this.parseAdditive();

      switch (token.value) {
        case "LT":
          left = left < right ? 1 : 0;
          break;
        case "LE":
          left = left <= right ? 1 : 0;
          break;
        case "GT":
          left = left > right ? 1 : 0;
          break;
        case "GE":
          left = left >= right ? 1 : 0;
          break;
        case "EQ":
          left = left === right ? 1 : 0;
          break;
        case "NE":
          left = left !== right ? 1 : 0;
          break;
      }
    }

    return left;
  }

  private parseAdditive(): number {
    let left = this.parseMultiplicative();

    while (true) {
      if (this.match("plus")) {
        left += this.parseMultiplicative();
        continue;
      }

      if (this.match("minus")) {
        left -= this.parseMultiplicative();
        continue;
      }

      break;
    }

    return left;
  }

  private parseMultiplicative(): number {
    let left = this.parseUnary();

    while (true) {
      if (this.match("star")) {
        left *= this.parseUnary();
        continue;
      }

      if (this.match("slash")) {
        const right = this.parseUnary();
        if (right === 0) {
          throw new Error("Division by zero");
        }
        left /= right;
        continue;
      }

      if (this.matchIdentifier("MOD")) {
        const right = this.parseUnary();
        if (right === 0) {
          throw new Error("Modulo by zero");
        }
        left %= right;
        continue;
      }

      break;
    }

    return left;
  }

  private parseUnary(): number {
    if (this.match("plus")) {
      return this.parseUnary();
    }

    if (this.match("minus")) {
      return -this.parseUnary();
    }

    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const token = this.peek();
    if (!token) {
      throw new Error("Unexpected end of expression");
    }

    if (this.match("number")) {
      return (this.tokens[this.index - 1] as { type: "number"; value: number }).value;
    }

    if (this.match("hash")) {
      const variableToken = this.peek();
      let variableIndex: number;

      if (this.match("number")) {
        variableIndex = Math.trunc((this.tokens[this.index - 1] as { type: "number"; value: number }).value);
      } else if (this.match("lbrack")) {
        const evaluated = this.parseOr();
        this.expect("rbrack");
        variableIndex = Math.trunc(evaluated);
      } else {
        throw new Error("Expected variable index after '#'");
      }

      if (!Number.isFinite(variableIndex)) {
        throw new Error(`Invalid variable index ${String(variableToken)}`);
      }

      return this.context.getVariable(variableIndex);
    }

    if (token.type === "identifier") {
      this.index += 1;
      const fn = token.value;
      if (this.match("lbrack") || this.match("lparen")) {
        const endToken = this.tokens[this.index - 1].type === "lbrack" ? "rbrack" : "rparen";
        const argument = this.parseOr();
        this.expect(endToken);
        return this.applyFunction(fn, argument);
      }
      throw new Error(`Unexpected identifier '${fn}'`);
    }

    if (this.match("lparen")) {
      const value = this.parseOr();
      this.expect("rparen");
      return value;
    }

    if (this.match("lbrack")) {
      const value = this.parseOr();
      this.expect("rbrack");
      return value;
    }

    throw new Error(`Unexpected token in expression: ${JSON.stringify(token)}`);
  }

  private applyFunction(name: string, value: number): number {
    switch (name) {
      case "ABS":
        return Math.abs(value);
      case "FIX":
        return Math.floor(value);
      case "FUP":
        return Math.ceil(value);
      case "ROUND":
        return Math.round(value);
      case "SQRT":
        if (value < 0) {
          throw new Error("SQRT received a negative value");
        }
        return Math.sqrt(value);
      default:
        throw new Error(`Unsupported function '${name}'`);
    }
  }

  private toBool(value: number): boolean {
    return Math.abs(value) > 1e-12;
  }

  private peek(): Token | undefined {
    return this.tokens[this.index];
  }

  private match(type: Token["type"]): boolean {
    const token = this.peek();
    if (token?.type !== type) {
      return false;
    }
    this.index += 1;
    return true;
  }

  private matchIdentifier(identifier: string): boolean {
    const token = this.peek();
    if (token?.type !== "identifier") {
      return false;
    }
    if (token.value !== identifier) {
      return false;
    }
    this.index += 1;
    return true;
  }

  private expect(type: Token["type"]): void {
    if (!this.match(type)) {
      throw new Error(`Expected token ${type}`);
    }
  }
}

export function evaluateExpression(expression: string, context: ExpressionContext): number {
  const tokens = tokenize(expression);
  const parser = new Parser(tokens, context);
  return parser.parse();
}

export function evaluateCondition(expression: string, context: ExpressionContext): boolean {
  return Math.abs(evaluateExpression(expression, context)) > 1e-12;
}
