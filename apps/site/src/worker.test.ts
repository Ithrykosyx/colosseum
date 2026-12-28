// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { LIVE_APPS, ROOT_DOMAIN } from '@colosseum/core/apps';
import worker from '@/worker';

const config = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../wrangler.json'), 'utf8'),
) as { routes: { pattern: string }[] };

/** Asks for an address, and says which file was looked up, or where it leads instead. */
async function visit(url: string) {
  let file: string | null = null;
  const ASSETS = {
    fetch: (request: Request) => {
      file = new URL(request.url).pathname;
      return Promise.resolve(new Response('page', { status: file === '/none' ? 404 : 200 }));
    },
  };
  const response = await worker.fetch(new Request(url), { ASSETS });
  return { file, response, leadsTo: response.headers.get('Location') };
}

it.each([
  ['the hub', 'https://ithrykosyx.com/', '/'],
  ['a page of the hub', 'https://ithrykosyx.com/key-vault/', '/key-vault/'],
  ['an app', 'https://erebus.ithrykosyx.com/', '/erebus/'],
  [
    'a file of an app',
    'https://prometheus.ithrykosyx.com/flags/se.svg',
    '/prometheus/flags/se.svg',
  ],
  ['a room', 'https://trivia.ithrykosyx.com/8MXWZT', '/trivia/'],
  ['a room typed in small letters', 'https://pallas.ithrykosyx.com/8mxwzt/', '/pallas/'],
  ['an app without rooms', 'https://erebus.ithrykosyx.com/8MXWZT', '/erebus/8MXWZT'],
  ['what cannot be a room', 'https://trivia.ithrykosyx.com/LOUNGE', '/trivia/LOUNGE'],
  ['something in a room', 'https://trivia.ithrykosyx.com/8MXWZT/a.svg', '/trivia/8MXWZT/a.svg'],
  ['no app', 'https://unknown.ithrykosyx.com/', '/'],
  ['an imitation', 'https://erebus.ithrykosyx.com.evil.example/', '/'],
])('finds the files of %s', async (_, url, file) => {
  expect((await visit(url)).file).toBe(file);
});

it.each([
  ['https://www.ithrykosyx.com/components/?a=1', 'https://ithrykosyx.com/components/?a=1'],
  ['https://ithrykosyx.com/vulcan', 'https://vulcan.ithrykosyx.com/'],
  ['https://ithrykosyx.com/trivia/?a=1', 'https://trivia.ithrykosyx.com/?a=1'],
  ['https://ithrykosyx.com/trivia/8MXWZT', 'https://trivia.ithrykosyx.com/8MXWZT'],
  ['https://vulcan.ithrykosyx.com/vulcan/', 'https://vulcan.ithrykosyx.com/'],
])('has one address for each page, so %s leads to it', async (from, to) => {
  const { file, leadsTo } = await visit(from);
  expect(leadsTo).toBe(to);
  expect(file).toBeNull();
});

it('lets nobody else show a page in a frame, and keeps its status', async () => {
  const { response } = await visit('https://ithrykosyx.com/none');
  expect(response.status).toBe(404);
  expect(response.headers.get('Content-Security-Policy')).toBe(
    'frame-ancestors https://ithrykosyx.com https://*.ithrykosyx.com',
  );
});

it('is reached at the address of every app', () => {
  const hosts = config.routes.map(({ pattern }) => pattern);
  const apps = LIVE_APPS.map(({ id }) => `${id}.${ROOT_DOMAIN}`);
  expect(hosts.sort()).toEqual([ROOT_DOMAIN, `www.${ROOT_DOMAIN}`, ...apps].sort());
});
