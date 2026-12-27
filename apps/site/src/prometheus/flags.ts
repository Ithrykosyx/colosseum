import { z } from 'zod';
import { createCookieStore } from '@colosseum/core/cookieStore';
import { mainColors, type Picture } from '@/prometheus/engine/picture';
import { DIRECTIONS, type Flag, type Stripe } from '@/prometheus/engine/paint';

export const MAX_STRIPES = 16;
export const MAX_NAME = 40;

export const flagSchema: z.ZodType<Flag> = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(MAX_NAME)
    // Half an emoji cannot be written to a cookie.
    .refine((name) => name.isWellFormed()),
  direction: z.enum(DIRECTIONS),
  stripes: z
    .array(
      z.object({
        color: z
          .string()
          .regex(/^#[0-9a-f]{6}$/i)
          .toLowerCase(),
        percent: z
          .number()
          .min(0)
          .max(1000)
          .transform((percent) => Number(percent.toFixed(2))),
      }),
    )
    .min(1)
    .max(MAX_STRIPES)
    .refine((stripes) => stripes.some(({ percent }) => percent > 0)),
});

export const equalStripes = (...colors: string[]): Stripe[] =>
  colors.map((color) => ({ color, percent: 100 / colors.length }));

const BUILT_IN_STRIPES = {
  placiosexual: equalStripes('#921c12', '#ffffff', '#636363', '#000000'),
  graysexual: equalStripes('#8026a2', '#979797', '#f5f5f5', '#979797', '#8026a2'),
  asexual: equalStripes('#000000', '#a3a3a3', '#ffffff', '#800080'),
  aromantic: equalStripes('#3da542', '#a7d379', '#ffffff', '#a9a9a9', '#000000'),
  rainbow: equalStripes('#e40303', '#ff8c00', '#ffed00', '#008026', '#004dff', '#750787'),
  transgender: equalStripes('#5bcefa', '#f5a9b8', '#ffffff', '#f5a9b8', '#5bcefa'),
  bisexual: [
    { color: '#d60270', percent: 40 },
    { color: '#9b4f96', percent: 20 },
    { color: '#0038a8', percent: 40 },
  ],
  pansexual: equalStripes('#ff218c', '#ffd800', '#21b1ff'),
  polysexual: equalStripes('#f714ba', '#01d66a', '#1594f6'),
  omnisexual: equalStripes('#fe9ace', '#ff53bf', '#200044', '#6760fe', '#8ea6ff'),
  lesbian: equalStripes(
    '#d52d00',
    '#ef7627',
    '#ff9a56',
    '#ffffff',
    '#d162a4',
    '#b55690',
    '#a30262',
  ),
  gayMen: equalStripes('#078d70', '#26ceaa', '#98e8c1', '#ffffff', '#7bade2', '#5049cc', '#3d1a78'),
  nonbinary: equalStripes('#fcf434', '#ffffff', '#9c59d1', '#2c2c2c'),
  genderqueer: equalStripes('#b57edc', '#ffffff', '#4a8123'),
  genderfluid: equalStripes('#ff76a4', '#ffffff', '#c011d7', '#000000', '#2f3cbe'),
  agender: equalStripes(
    '#000000',
    '#bcc4c7',
    '#ffffff',
    '#b7f684',
    '#ffffff',
    '#bcc4c7',
    '#000000',
  ),
} satisfies Record<string, Stripe[]>;

export type BuiltInId = keyof typeof BUILT_IN_STRIPES;
export const BUILT_IN_IDS = Object.keys(BUILT_IN_STRIPES) as BuiltInId[];

/** The prefix keeps a person's own flag from ever replacing a built-in one. */
export type FlagId = BuiltInId | `own:${string}` | `country:${string}`;
export const ownId = (name: string): FlagId => `own:${name}`;

/** A flag too intricate for stripes: a picture, fetched when it is chosen. */
export interface Country {
  name: string;
  country: string;
}
export type FlagLibrary = ReadonlyMap<FlagId, Flag | Country>;

/** A person's own first, then every other by name. */
export function toLibrary(
  own: readonly Flag[],
  nameOf: (id: BuiltInId) => string,
  countries: ReadonlyMap<string, string>,
  locale: string,
): FlagLibrary {
  const known = [
    ...BUILT_IN_IDS.map((id): [FlagId, Flag] => [
      id,
      { name: nameOf(id), direction: 'horizontal', stripes: BUILT_IN_STRIPES[id] },
    ]),
    ...[...countries].map(([country, name]): [FlagId, Country] => [
      `country:${country}`,
      { name, country },
    ]),
  ].sort(([, a], [, b]) => a.name.localeCompare(b.name, locale));
  return new Map<FlagId, Flag | Country>([
    ...own.map((flag): [FlagId, Flag] => [ownId(flag.name), flag]),
    ...known,
  ]);
}

/** Written as d60270_40-9b4f96_20, because a cookie is small and escapes most punctuation. */
export function packStripes(stripes: readonly Stripe[]): string {
  return stripes.map(({ color, percent }) => `${color.slice(1)}_${percent}`).join('-');
}
export function unpackStripes(packed: string): Stripe[] {
  return packed.split('-').map((stripe) => {
    const [color = '', percent] = stripe.split('_');
    return { color: `#${color}`, percent: Number(percent) };
  });
}

const packedFlag = z
  .object({ name: z.string(), direction: z.enum(DIRECTIONS), stripes: z.string() })
  .refine(
    (flag) => flagSchema.safeParse({ ...flag, stripes: unpackStripes(flag.stripes) }).success,
  );

const store = createCookieStore<z.infer<typeof packedFlag>[]>({
  name: 'prometheus.flags',
  schema: z.array(packedFlag),
  fallback: [],
});

export const useOwnFlags = store.useValue;
export const unpackFlags = (packed: ReturnType<typeof store.get>): Flag[] =>
  packed.map((flag) => ({ ...flag, stripes: unpackStripes(flag.stripes) }));

/** Adds a flag, or replaces the one with its name. Returns false, changing nothing, if full. */
export function saveOwnFlag(flag: Flag): boolean {
  const before = store.get();
  const packed = { ...flag, stripes: packStripes(flag.stripes) };
  const saved = store.set([...before.filter(({ name }) => name !== flag.name), packed]);
  if (!saved) store.set(before);
  return saved;
}

export function deleteOwnFlag(name: string): void {
  store.set(store.get().filter((flag) => flag.name !== name));
}

/** The colors a flag lends to a pattern. */
export function colorsOf(flag: Flag | Picture): string[] {
  if ('pixels' in flag) return mainColors(flag);
  return flag.stripes.filter(({ percent }) => percent > 0).map(({ color }) => color);
}

const GRADIENT_DIRECTIONS: Record<Flag['direction'], string> = {
  horizontal: 'to bottom',
  vertical: 'to right',
  'diag-down': 'to bottom right',
  'diag-up': 'to top right',
};

export function flagGradient({ direction, stripes }: Flag): string {
  const total = stripes.reduce((sum, { percent }) => sum + percent, 0) || 1;
  let at = 0;
  const stops = stripes.map(({ color, percent }) => {
    const start = at;
    at += (percent / total) * 100;
    return `${color} ${start.toFixed(2)}% ${at.toFixed(2)}%`;
  });
  return `linear-gradient(${GRADIENT_DIRECTIONS[direction]}, ${stops.join(', ')})`;
}
