import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LIVE_APPS } from '@colosseum/core/apps';
import { ArtemisLogo } from '@colosseum/ui/icons/ArtemisLogo';
import { generateStaticParams, GET } from '@/app/brand/[manifest]/route';
import { describeApp, manifestName } from '@/metadata';

const PUBLIC = path.resolve(import.meta.dirname, '../public');

it('asks search engines to stay out of every app', () => {
  for (const app of ['hub', ...LIVE_APPS.map(({ id }) => id)] as const) {
    expect(describeApp(app, '', '').robots).toMatchObject({ index: false, follow: false });
  }
});

it('has a manifest for every app, whose icons all exist', async () => {
  const made = generateStaticParams().map(({ manifest }) => manifest);
  expect(made).toEqual([manifestName('hub'), ...LIVE_APPS.map(({ id }) => manifestName(id))]);
  for (const manifest of made) {
    const response = await GET(new Request('https://ithrykosyx.com/'), {
      params: Promise.resolve({ manifest }),
    });
    const { name, icons } = (await response.json()) as { name: string; icons: { src: string }[] };
    expect(name).not.toBe('');
    for (const { src } of icons) expect(readFileSync(path.join(PUBLIC, src))).not.toHaveLength(0);
  }
});

it('keeps the icon of the site the same drawing as the logo', () => {
  /** Without what may differ: the ids, and the attributes of the outermost element. */
  const drawing = (svg: string) =>
    svg
      .replace(/^<svg[^>]*>/, '')
      .replace(/id="[^"]*"/g, 'id')
      .replace(/url\(#[^)]*\)/g, 'url')
      .trim();
  const icon = readFileSync(path.join(PUBLIC, 'brand/icon.svg'), 'utf8');
  expect(drawing(icon)).toBe(drawing(renderToStaticMarkup(<ArtemisLogo />)));
});
