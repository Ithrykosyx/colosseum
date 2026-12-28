import { LIVE_APPS } from '@colosseum/core/apps';
import en from '@colosseum/core/messages/en.json';
import type { ShellApp } from '@colosseum/ui/components/AppShell';
import { palette } from '@colosseum/ui/styles/tokens';
import { iconsOf, manifestName } from '@/metadata';

/** One manifest for each app, since each lives at an address of its own. */
export const dynamic = 'force-static';
export const dynamicParams = false;

const NAMES = new Map<string, { name: string; description: string; app: ShellApp }>([
  [manifestName('hub'), { name: en.hub.title, description: en.hub.tagline, app: 'hub' }],
  ...LIVE_APPS.map(({ id }) => {
    const { name, tagline } = en.apps[id];
    return [manifestName(id), { name, description: tagline, app: id }] as const;
  }),
]);

export const generateStaticParams = () => [...NAMES.keys()].map((manifest) => ({ manifest }));

export async function GET(_: Request, { params }: { params: Promise<{ manifest: string }> }) {
  const about = NAMES.get((await params).manifest);
  if (!about) return new Response(null, { status: 404 });
  const { bg } = palette('dark', 'default');
  const { name, description, app } = about;
  const icons = iconsOf(app);
  const manifest = {
    name,
    description,
    short_name: name,
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: bg,
    theme_color: bg,
    icons: [
      { src: `${icons}/icon.svg`, sizes: 'any', type: 'image/svg+xml' },
      { src: `${icons}/icon-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${icons}/icon-512.png`, sizes: '512x512', type: 'image/png' },
      {
        src: `${icons}/icon-maskable.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
  return Response.json(manifest, { headers: { 'Content-Type': 'application/manifest+json' } });
}
