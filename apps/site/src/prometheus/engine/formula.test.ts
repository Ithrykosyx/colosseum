import { describe, expect, it } from 'vitest';
import { FUNCTION_NAMES, readFormula } from '@/prometheus/engine/formula';
import { EXAMPLES } from '@/prometheus/settings';

const SCOPE = { x: 2, y: 3, r: 5, a: 0.5, k: 10 };

function value(text: string): number {
  const { formula, problem } = readFormula(text);
  if (!formula) throw new Error(`${text}: ${problem}`);
  return formula(SCOPE);
}

describe('readFormula', () => {
  it.each([
    ['1 + 2 * 3', 7],
    ['(1 + 2) * 3', 9],
    ['8 - 3 - 2', 3],
    ['2 ^ 3 ^ 2', 512],
    ['-x^2', -4],
    ['2^-1', 0.5],
    ['7 % 4', 3],
    ['.5 + 1.', 1.5],
    ['x y', 6],
    ['xy', 6],
    ['2x', 4],
    ['3sin(0) + 2(x + 1)', 6],
    ['(x)(y)', 6],
    ['1/2x', 1],
    ['k ln(e)', 10],
    ['mod(-1, 3)', 2],
    ['HYPOT(3, 4)', 5],
    ['2 × 6 ÷ 4 − 1', 2],
    ['π / pi', 1],
  ])('works out %s', (text, expected) => {
    expect(value(text)).toBeCloseTo(expected, 10);
  });

  it.each([
    ['', 'empty', ''],
    ['2 +', 'unfinished', ''],
    ['sin(x', 'unfinished', ''],
    ['sin x', 'unexpected', 'x'],
    ['x)', 'unexpected', ')'],
    ['2 * * 3', 'unexpected', '*'],
    ['foo(x)', 'unknown', 'foo'],
    ['x = 3', 'unknown', '='],
    ['max(x)', 'arguments', 'max'],
    ['sin(x, y)', 'arguments', 'sin'],
  ])('says what is wrong with "%s"', (text, problem, near) => {
    expect(readFormula(text)).toEqual({ problem, near });
  });

  it.each(['constructor', 'toString(x)', '__proto__', 'alert(1)', 'x; y', 'x[0]', '`x`'])(
    'cannot reach anything but math: %s',
    (text) => {
      expect(readFormula(text).problem).toBeDefined();
    },
  );

  it('reads every example, and knows every function it lists', () => {
    for (const text of Object.values(EXAMPLES)) expect(value(text)).toBeTypeOf('number');
    for (const name of FUNCTION_NAMES) {
      expect(
        readFormula(`${name}(0.5)`).formula ?? readFormula(`${name}(0.5, 2)`).formula,
      ).toBeDefined();
    }
  });
});
