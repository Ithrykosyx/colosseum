import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

interface Tree {
  [key: string]: string | Tree;
}
type Flat = Record<string, string>;

const DIR = path.resolve(import.meta.dirname, '../packages/core/src/messages');
const LOCK = path.join(DIR, 'translated.lock');
const TRANSLATIONS = ['es', 'fr', 'sv', 'ja'];

export function flatten(tree: Tree, prefix = ''): Flat {
  return Object.assign(
    {},
    ...Object.entries(tree).map(([key, value]) =>
      typeof value === 'string'
        ? { [`${prefix}${key}`]: value }
        : flatten(value, `${prefix}${key}.`),
    ),
  ) as Flat;
}

/** Each once, as languages differ in how many plural branches repeat it. Skips the text inside those. */
function placeholders(message: string): string {
  const names = [...message.matchAll(/\{\s*(\w+)\s*[,}]/g)].map((match) => match[1]);
  return [...new Set(names)].sort().join();
}

/** What stops `translation` from being a complete, usable copy of `source`. */
export function compare(source: Flat, translation: Flat): string[] {
  return [
    ...Object.keys(source).flatMap((key) => {
      const translated = translation[key];
      if (!translated?.trim()) return [`missing: ${key}`];
      return placeholders(source[key] ?? '') === placeholders(translated)
        ? []
        : [`placeholders differ: ${key}`];
    }),
    ...Object.keys(translation)
      .filter((key) => !(key in source))
      .map((key) => `not in en.json: ${key}`),
  ];
}

/** One line per English string, so a changed string shows up as untranslated. */
export function fingerprint(source: Flat): string[] {
  return Object.keys(source)
    .sort()
    .map((key) => {
      const hash = createHash('sha256')
        .update(source[key] ?? '')
        .digest('hex');
      return `${key} ${hash.slice(0, 12)}`;
    });
}

function read(locale: string): Flat {
  return flatten(JSON.parse(readFileSync(path.join(DIR, `${locale}.json`), 'utf8')) as Tree);
}

function main(command: string | undefined): void {
  const source = read('en');
  const problems = TRANSLATIONS.flatMap((locale) =>
    compare(source, read(locale)).map((problem) => `${locale}.json ${problem}`),
  );

  if (command === 'stamp' && problems.length === 0) {
    writeFileSync(LOCK, `${fingerprint(source).join('\n')}\n`);
  } else if (command === 'check') {
    const translated = new Set(readFileSync(LOCK, 'utf8').split('\n'));
    problems.push(
      ...fingerprint(source)
        .filter((line) => !translated.has(line))
        .map((line) => `en.json changed: retranslate ${line.split(' ')[0]}, then i18n:stamp`),
    );
  } else if (command !== 'stamp') {
    problems.push('usage: i18n.ts <check|stamp>');
  }

  if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`${Object.keys(source).length} strings, ${TRANSLATIONS.length} translations: ok`);
  }
}

if (import.meta.main) main(process.argv[2]);
