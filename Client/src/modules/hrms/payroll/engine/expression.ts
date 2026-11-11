import Decimal from 'decimal.js';

// Configure Decimal.js for financial accuracy (round half up, 28 digits of precision)
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export type Token =
  | { type: 'NUMBER'; value: Decimal }
  | { type: 'IDENT'; value: string }
  | { type: 'OP'; value: string }
  | { type: 'LPAREN' }
  | { type: 'RPAREN' }
  | { type: 'COMMA' };

export const WHITELISTED_FUNCTIONS = new Set(['MIN', 'MAX', 'ROUND', 'IF', 'ABS', 'FLOOR', 'CEIL']);

/**
 * Tokenize a formula string into safe syntax tokens
 */
export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const str = input.trim();

  while (i < str.length) {
    const ch = str[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'RPAREN' });
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'COMMA' });
      i++;
      continue;
    }

    // Two-character operators
    if (i + 1 < str.length) {
      const two = str.slice(i, i + 2);
      if (two === '==' || two === '!=' || two === '<=' || two === '>=') {
        tokens.push({ type: 'OP', value: two });
        i += 2;
        continue;
      }
    }

    // Single-character operators
    if (['+', '-', '*', '/', '%', '^', '<', '>'].includes(ch)) {
      tokens.push({ type: 'OP', value: ch });
      i++;
      continue;
    }

    // String literals
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let strVal = '';
      while (i < str.length && str[i] !== quote) {
        strVal += str[i];
        i++;
      }
      if (i < str.length) i++;
      tokens.push({ type: 'IDENT', value: strVal });
      continue;
    }

    // Numbers (integers or decimals)
    if (/\d/.test(ch) || (ch === '.' && i + 1 < str.length && /\d/.test(str[i + 1]))) {
      let numStr = '';
      let dotCount = 0;
      while (i < str.length && /[\d.]/.test(str[i])) {
        if (str[i] === '.') {
          dotCount++;
          if (dotCount > 1) {
            throw new Error(`Invalid numeric literal near '${numStr}.' at index ${i}`);
          }
        }
        numStr += str[i];
        i++;
      }
      tokens.push({ type: 'NUMBER', value: new Decimal(numStr) });
      continue;
    }

    // Identifiers (Variable names or function names)
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < str.length && /[a-zA-Z0-9_]/.test(str[i])) {
        ident += str[i];
        i++;
      }
      tokens.push({ type: 'IDENT', value: ident.toUpperCase() });
      continue;
    }

    throw new Error(`Unexpected character in formula: '${ch}' at index ${i}`);
  }

  return tokens;
}

export type ASTNode =
  | { type: 'Literal'; value: Decimal }
  | { type: 'Variable'; name: string }
  | { type: 'Binary'; op: string; left: ASTNode; right: ASTNode }
  | { type: 'Unary'; op: string; argument: ASTNode }
  | { type: 'FunctionCall'; name: string; args: ASTNode[] };

/**
 * Recursive descent parser for formula AST (zero eval / Function)
 */
export class ExpressionParser {
  private tokens: Token[];
  private pos = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    const t = this.tokens[this.pos];
    this.pos++;
    return t;
  }

  public parse(): ASTNode {
    if (this.tokens.length === 0) {
      return { type: 'Literal', value: new Decimal(0) };
    }
    const node = this.parseComparison();
    if (this.pos < this.tokens.length) {
      throw new Error(`Unexpected token at end of formula: ${JSON.stringify(this.peek())}`);
    }
    return node;
  }

  private parseComparison(): ASTNode {
    let left = this.parseAdditive();

    while (
      this.peek()?.type === 'OP' &&
      ['==', '!=', '<', '<=', '>', '>='].includes((this.peek() as Extract<Token, { type: 'OP' }>).value)
    ) {
      const op = (this.consume() as Extract<Token, { type: 'OP' }>).value;
      const right = this.parseAdditive();
      left = { type: 'Binary', op, left, right };
    }

    return left;
  }

  private parseAdditive(): ASTNode {
    let left = this.parseMultiplicative();

    while (
      this.peek()?.type === 'OP' &&
      ['+', '-'].includes((this.peek() as Extract<Token, { type: 'OP' }>).value)
    ) {
      const op = (this.consume() as Extract<Token, { type: 'OP' }>).value;
      const right = this.parseMultiplicative();
      left = { type: 'Binary', op, left, right };
    }

    return left;
  }

  private parseMultiplicative(): ASTNode {
    let left = this.parseExponent();

    while (
      this.peek()?.type === 'OP' &&
      ['*', '/', '%'].includes((this.peek() as Extract<Token, { type: 'OP' }>).value)
    ) {
      const op = (this.consume() as Extract<Token, { type: 'OP' }>).value;
      const right = this.parseExponent();
      left = { type: 'Binary', op, left, right };
    }

    return left;
  }

  private parseExponent(): ASTNode {
    let left = this.parseUnary();

    while (this.peek()?.type === 'OP' && (this.peek() as Extract<Token, { type: 'OP' }>).value === '^') {
      const op = (this.consume() as Extract<Token, { type: 'OP' }>).value;
      const right = this.parseUnary();
      left = { type: 'Binary', op, left, right };
    }

    return left;
  }

  private parseUnary(): ASTNode {
    if (
      this.peek()?.type === 'OP' &&
      ['+', '-'].includes((this.peek() as Extract<Token, { type: 'OP' }>).value)
    ) {
      const op = (this.consume() as Extract<Token, { type: 'OP' }>).value;
      const argument = this.parseUnary();
      return { type: 'Unary', op, argument };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ASTNode {
    const token = this.peek();

    if (!token) {
      throw new Error('Unexpected end of formula');
    }

    if (token.type === 'NUMBER') {
      this.consume();
      return { type: 'Literal', value: token.value };
    }

    if (token.type === 'LPAREN') {
      this.consume();
      const expr = this.parseComparison();
      const closing = this.peek();
      if (!closing || closing.type !== 'RPAREN') {
        throw new Error("Missing closing parenthesis ')'");
      }
      this.consume();
      return expr;
    }

    if (token.type === 'IDENT') {
      const name = token.value;
      this.consume();

      if (this.peek()?.type === 'LPAREN') {
        if (!WHITELISTED_FUNCTIONS.has(name)) {
          throw new Error(
            `Unauthorized or unknown function '${name}'. Whitelisted functions: ${Array.from(WHITELISTED_FUNCTIONS).join(', ')}`
          );
        }

        this.consume();
        const args: ASTNode[] = [];

        if (this.peek()?.type !== 'RPAREN') {
          while (true) {
            args.push(this.parseComparison());
            if (this.peek()?.type === 'COMMA') {
              this.consume();
            } else {
              break;
            }
          }
        }

        if (this.peek()?.type !== 'RPAREN') {
          throw new Error(`Missing closing parenthesis ')' for function '${name}'`);
        }
        this.consume();

        return { type: 'FunctionCall', name, args };
      }

      return { type: 'Variable', name };
    }

    throw new Error(`Unexpected token: ${JSON.stringify(token)}`);
  }
}

export function evaluateAST(node: ASTNode, variables: Record<string, Decimal | number>): Decimal {
  switch (node.type) {
    case 'Literal':
      return node.value;

    case 'Variable': {
      const key = node.name.toUpperCase();
      if (Object.prototype.hasOwnProperty.call(variables, key)) {
        const val = variables[key];
        return val instanceof Decimal ? val : new Decimal(val || 0);
      }
      throw new Error(`Variable '${node.name}' not found in formula context`);
    }

    case 'Unary': {
      const arg = evaluateAST(node.argument, variables);
      if (node.op === '-') return arg.negated();
      if (node.op === '+') return arg;
      throw new Error(`Unsupported unary operator: ${node.op}`);
    }

    case 'Binary': {
      const l = evaluateAST(node.left, variables);
      const r = evaluateAST(node.right, variables);

      switch (node.op) {
        case '+':
          return l.plus(r);
        case '-':
          return l.minus(r);
        case '*':
          return l.times(r);
        case '/':
          return r.isZero() ? new Decimal(0) : l.dividedBy(r);
        case '%':
          return r.isZero() ? new Decimal(0) : l.modulo(r);
        case '^':
          return l.pow(r);
        case '==':
          return l.equals(r) ? new Decimal(1) : new Decimal(0);
        case '!=':
          return !l.equals(r) ? new Decimal(1) : new Decimal(0);
        case '<':
          return l.lessThan(r) ? new Decimal(1) : new Decimal(0);
        case '<=':
          return l.lessThanOrEqualTo(r) ? new Decimal(1) : new Decimal(0);
        case '>':
          return l.greaterThan(r) ? new Decimal(1) : new Decimal(0);
        case '>=':
          return l.greaterThanOrEqualTo(r) ? new Decimal(1) : new Decimal(0);
        default:
          throw new Error(`Unsupported binary operator: ${node.op}`);
      }
    }

    case 'FunctionCall': {
      const evaluatedArgs = node.args.map((a) => evaluateAST(a, variables));

      switch (node.name) {
        case 'MIN': {
          if (evaluatedArgs.length === 0) throw new Error('MIN expects at least 1 argument');
          return Decimal.min(...evaluatedArgs);
        }
        case 'MAX': {
          if (evaluatedArgs.length === 0) throw new Error('MAX expects at least 1 argument');
          return Decimal.max(...evaluatedArgs);
        }
        case 'ROUND': {
          if (evaluatedArgs.length < 1 || evaluatedArgs.length > 2) {
            throw new Error('ROUND expects 1 or 2 arguments: ROUND(value, [decimals])');
          }
          const decimals = evaluatedArgs.length === 2 ? evaluatedArgs[1].toNumber() : 0;
          return evaluatedArgs[0].toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP);
        }
        case 'IF': {
          if (evaluatedArgs.length !== 3) {
            throw new Error('IF expects 3 arguments: IF(condition, trueVal, falseVal)');
          }
          const cond = !evaluatedArgs[0].isZero();
          return cond ? evaluatedArgs[1] : evaluatedArgs[2];
        }
        case 'ABS': {
          if (evaluatedArgs.length !== 1) throw new Error('ABS expects 1 argument');
          return evaluatedArgs[0].abs();
        }
        case 'FLOOR': {
          if (evaluatedArgs.length !== 1) throw new Error('FLOOR expects 1 argument');
          return evaluatedArgs[0].floor();
        }
        case 'CEIL': {
          if (evaluatedArgs.length !== 1) throw new Error('CEIL expects 1 argument');
          return evaluatedArgs[0].ceil();
        }
        default:
          throw new Error(`Function '${node.name}' is not supported`);
      }
    }
  }
}

export function extractASTVariables(node: ASTNode, out: Set<string> = new Set()): Set<string> {
  switch (node.type) {
    case 'Variable':
      out.add(node.name.toUpperCase());
      break;
    case 'Unary':
      extractASTVariables(node.argument, out);
      break;
    case 'Binary':
      extractASTVariables(node.left, out);
      extractASTVariables(node.right, out);
      break;
    case 'FunctionCall':
      for (const arg of node.args) {
        extractASTVariables(arg, out);
      }
      break;
    case 'Literal':
      break;
  }
  return out;
}

export function evaluateFormula(formula: string, variables: Record<string, Decimal | number>): Decimal {
  if (!formula || !formula.trim()) return new Decimal(0);
  const tokens = tokenize(formula);
  const parser = new ExpressionParser(tokens);
  const ast = parser.parse();
  return evaluateAST(ast, variables);
}

export function extractFormulaVariables(formula: string): string[] {
  if (!formula || !formula.trim()) return [];
  const tokens = tokenize(formula);
  const parser = new ExpressionParser(tokens);
  const ast = parser.parse();
  const set = extractASTVariables(ast);
  return Array.from(set);
}
