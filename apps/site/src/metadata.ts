import type { Metadata } from 'next';
import type { ShellApp } from '@colosseum/ui/components/AppShell';

/** The site is for people who are given its address, so search engines are asked to stay out. */
export const HIDDEN: Metadata['robots'] = {
  index: false,
  follow: false,
  noarchive: true,
  nosnippet: true,
  noimageindex: true,
};

export const manifestName = (app: ShellApp) => `${app}.webmanifest`;

/** Where the icons of an app are: the hub has the logo, and every app its own picture. */
export const iconsOf = (app: ShellApp) => (app === 'hub' ? '/brand' : `/brand/${app}`);

/** What the pages of an app say about themselves. `/brand` is the same on every subdomain. */
export function describeApp(app: ShellApp, title: string, description: string): Metadata {
  const icons = iconsOf(app);
  return {
    title,
    description,
    robots: HIDDEN,
    manifest: `/brand/${manifestName(app)}`,
    icons: {
      icon: [
        { url: `${icons}/icon.svg`, type: 'image/svg+xml' },
        { url: `${icons}/icon-192.png`, type: 'image/png', sizes: '192x192' },
      ],
      apple: `${icons}/icon-180.png`,
    },
  };
}
