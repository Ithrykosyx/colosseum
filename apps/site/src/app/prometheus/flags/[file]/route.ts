import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { COUNTRY_CODES } from '@/prometheus/countries';

/** Copied out of the flag-icons package when the site is built, so each is an ordinary file. */
export const dynamic = 'force-static';
export const dynamicParams = false;

const DIRECTORY = path.join(process.cwd(), '../../node_modules/flag-icons/flags/4x3');

export const generateStaticParams = () => COUNTRY_CODES.map((code) => ({ file: `${code}.svg` }));

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!COUNTRY_CODES.includes(file.replace(/\.svg$/, ''))) {
    return new Response(null, { status: 404 });
  }
  return new Response(await readFile(path.join(DIRECTORY, file)), {
    headers: { 'Content-Type': 'image/svg+xml' },
  });
}
