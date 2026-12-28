import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { RootDocument } from '@colosseum/ui/components/RootDocument';

it('has the font of its titles fetched along with the page, and never shows another first', () => {
  const page = renderToStaticMarkup(<RootDocument app="hub">{null}</RootDocument>);
  const font = /<link rel="preload" href="[^"]*?([^/"]+\.woff2)" as="font"[^>]*crossorigin/i.exec(
    page,
  );
  const styles = readFileSync(path.resolve(import.meta.dirname, '../styles/fonts.css'), 'utf8');
  expect(font?.[1]).toBeTruthy();
  // Another file than the styles ask for would be fetched for nothing.
  expect(styles).toContain(`/${font?.[1] ?? ''}'`);
  expect(styles).not.toMatch(/font-display: (?!block)/);
});
