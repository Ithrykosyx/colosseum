import { layeredNoise } from '@/prometheus/engine/noise';

/** What a formula may mention: position, distance and angle from the middle, and one free number. */
export interface Scope {
  x: number;
  y: number;
  r: number;
  a: number;
  k: number;
}
export type Formula = (scope: Scope) => number;

export type FormulaProblem = 'empty' | 'unknown' | 'unexpected' | 'unfinished' | 'arguments';
export type FormulaResult =
  | { formula: Formula; problem?: undefined }
  | { formula?: undefined; problem: FormulaProblem; near: string };

export const MAX_FORMULA = 200;

const VARIABLES: Record<string, Formula> = {
  x: (scope) => scope.x,
  y: (scope) => scope.y,
  r: (scope) => scope.r,
  a: (scope) => scope.a,
  k: (scope) => scope.k,
};
const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  tau: Math.PI * 2,
  e: Math.E,
  phi: (1 + Math.sqrt(5)) / 2,
};
/** Each with how many values it takes. */
const FUNCTIONS: Record<string, [count: number, apply: (...values: number[]) => number]> = {
  sin: [1, Math.sin],
  cos: [1, Math.cos],
  tan: [1, Math.tan],
  asin: [1, Math.asin],
  acos: [1, Math.acos],
  atan: [1, Math.atan],
  sinh: [1, Math.sinh],
  cosh: [1, Math.cosh],
  tanh: [1, Math.tanh],
  sqrt: [1, Math.sqrt],
  cbrt: [1, Math.cbrt],
  abs: [1, Math.abs],
  sign: [1, Math.sign],
  exp: [1, Math.exp],
  ln: [1, Math.log],
  log: [1, Math.log10],
  floor: [1, Math.floor],
  ceil: [1, Math.ceil],
  round: [1, Math.round],
  fract: [1, (value = 0) => value - Math.floor(value)],
  min: [2, Math.min],
  max: [2, Math.max],
  mod: [2, (value = 0, by = 1) => value - by * Math.floor(value / by)],
  hypot: [2, Math.hypot],
  noise: [2, (x = 0, y = 0) => layeredNoise(x, y, 1)],
};
export const FUNCTION_NAMES = Object.keys(FUNCTIONS);

const own = <T>(record: Record<string, T>, name: string): T | undefined =>
  Object.hasOwn(record, name) ? record[name] : undefined;

const TOKEN = /\s*(?:(\d+\.?\d*|\.\d+)|([a-z]+)|([-+*/%^(),]))/y;
const SYMBOLS: Record<string, string> = { '×': '*', '·': '*', '÷': '/', '−': '-', π: 'pi' };

class Problem extends Error {
  constructor(
    readonly problem: FormulaProblem,
    readonly near: string,
  ) {
    super(problem);
  }
}

/** Splits names that were run together, such as `xy`, if every letter is a variable. */
function splitName(name: string): string[] {
  const known = [VARIABLES, CONSTANTS, FUNCTIONS].some((names) => own<unknown>(names, name));
  if (known) return [name];
  const letters = name.split('');
  if (letters.every((letter) => own(VARIABLES, letter))) return letters;
  throw new Problem('unknown', name);
}

function tokenize(text: string): string[] {
  const source = text.toLowerCase().replace(/[×·÷−π]/g, (symbol) => SYMBOLS[symbol] ?? symbol);
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  while (source.slice(TOKEN.lastIndex).trim() !== '') {
    const from = TOKEN.lastIndex;
    const match = TOKEN.exec(source);
    if (!match)
      throw new Problem(
        'unknown',
        String.fromCodePoint(source.slice(from).trim().codePointAt(0) ?? 0),
      );
    const [, number, name, symbol] = match;
    if (name) tokens.push(...splitName(name));
    else tokens.push(number ?? symbol ?? '');
  }
  return tokens;
}

/** Reads a formula into nested functions. Nothing typed is ever run as code. */
class Parser {
  private at = 0;

  constructor(private readonly tokens: readonly string[]) {}

  parse(): Formula {
    if (this.tokens.length === 0) throw new Problem('empty', '');
    const formula = this.sum();
    if (this.next !== undefined) throw new Problem('unexpected', this.next);
    return formula;
  }

  private get next(): string | undefined {
    return this.tokens[this.at];
  }

  private accept(...symbols: string[]): string | null {
    const token = this.next;
    if (token === undefined || !symbols.includes(token)) return null;
    this.at++;
    return token;
  }

  private expect(symbol: string): void {
    if (this.accept(symbol)) return;
    throw this.next === undefined
      ? new Problem('unfinished', '')
      : new Problem('unexpected', this.next);
  }

  private sum(): Formula {
    let left = this.product();
    for (let sign = this.accept('+', '-'); sign; sign = this.accept('+', '-')) {
      const [a, b] = [left, this.product()];
      left = sign === '+' ? (scope) => a(scope) + b(scope) : (scope) => a(scope) - b(scope);
    }
    return left;
  }

  private product(): Formula {
    let left = this.signed();
    for (;;) {
      const sign = this.accept('*', '/', '%');
      // Two things side by side are multiplied: 2x, 3sin(x), (x)(y).
      if (!sign && !/^[\d.a-z(]/.test(this.next ?? '')) return left;
      const [a, b] = [left, this.signed()];
      if (sign === '/') left = (scope) => a(scope) / b(scope);
      else if (sign === '%') left = (scope) => a(scope) % b(scope);
      else left = (scope) => a(scope) * b(scope);
    }
  }

  private signed(): Formula {
    const sign = this.accept('-', '+');
    if (!sign) return this.power();
    const value = this.signed();
    return sign === '-' ? (scope) => -value(scope) : value;
  }

  private power(): Formula {
    const base = this.value();
    if (!this.accept('^')) return base;
    // Right to left, and binding tighter than a minus in front: -x^2 is -(x^2).
    const exponent = this.signed();
    return (scope) => base(scope) ** exponent(scope);
  }

  private value(): Formula {
    if (this.accept('(')) {
      const inner = this.sum();
      this.expect(')');
      return inner;
    }
    const token = this.next;
    if (token === undefined) throw new Problem('unfinished', '');
    this.at++;
    const constant = /^[\d.]/.test(token) ? Number(token) : own(CONSTANTS, token);
    if (constant !== undefined) return () => constant;
    const variable = own(VARIABLES, token);
    if (variable) return variable;
    const known = own(FUNCTIONS, token);
    if (!known) throw new Problem('unexpected', token);
    return this.call(token, ...known);
  }

  private call(name: string, count: number, apply: (...values: number[]) => number): Formula {
    this.expect('(');
    const inputs = [this.sum()];
    while (this.accept(',')) inputs.push(this.sum());
    this.expect(')');
    const [first, second] = inputs;
    if (inputs.length !== count || !first) throw new Problem('arguments', name);
    // Spelled out rather than spread, because this runs once for every pixel.
    if (!second) return (scope) => apply(first(scope));
    return (scope) => apply(first(scope), second(scope));
  }
}

export function readFormula(text: string): FormulaResult {
  try {
    return { formula: new Parser(tokenize(text.slice(0, MAX_FORMULA))).parse() };
  } catch (error) {
    if (error instanceof Problem) return { problem: error.problem, near: error.near };
    throw error;
  }
}
