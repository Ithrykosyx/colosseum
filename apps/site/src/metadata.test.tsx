import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LIVE_APPS } from '@colosseum/core/apps';
import type { ShellApp } from '@colosseum/ui/components/AppShell';
import { AppArt } from '@colosseum/ui/icons/appIcons';
import { ArtemisLogo } from '@colosseum/ui/icons/ArtemisLogo';
import { generateStaticParams, GET } from '@/app/brand/[manifest]/route';
import { describeApp, iconsOf, manifestName } from '@/metadata';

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

it('gives every app icons of its own, which all exist', () => {
  const all = LIVE_APPS.map(({ id }) => {
    const { icons } = describeApp(id, '', '');
    const files = [...JSON.stringify(icons).matchAll(/"(\/brand\/[^"]+)"/g)].map(([, src]) => src);
    expect(files).toHaveLength(3);
    for (const src of files) {
      expect(src).toContain(`/${id}/`);
      expect(readFileSync(path.join(PUBLIC, src ?? ''))).not.toHaveLength(0);
    }
    return readFileSync(path.join(PUBLIC, iconsOf(id), 'icon-192.png')).toString('base64');
  });
  expect(new Set(all).size).toBe(LIVE_APPS.length);
});

describe('the icon', () => {
  /** Without what may differ: the ids, and the outermost element. */
  const drawing = (svg: string) =>
    svg
      .replace(/^<svg[^>]*>/, '')
      .replace(/<\/svg>\s*$/, '')
      .replace(/id="[^"]*"/g, 'id')
      .replace(/url\(#[^)]*\)/g, 'url')
      .trim();
  const iconOf = (app: ShellApp) =>
    drawing(readFileSync(path.join(PUBLIC, iconsOf(app), 'icon.svg'), 'utf8'));

  it('of the hub is the same drawing as the logo', () => {
    expect(iconOf('hub')).toBe(drawing(renderToStaticMarkup(<ArtemisLogo />)));
  });

  it.each(LIVE_APPS)('of $id is the same drawing as its picture', ({ id }) => {
    expect(iconOf(id)).toContain(drawing(renderToStaticMarkup(<AppArt app={id} tab />)));
  });
});
