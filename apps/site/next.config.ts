import path from 'node:path';
import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

const shared: NextConfig = {
  trailingSlash: true,
  reactStrictMode: true,
  agentRules: false,
  experimental: { agentUpgrade: false },
  transpilePackages: ['@colosseum/core', '@colosseum/ui'],
  turbopack: { root: path.resolve(import.meta.dirname, '../..') },
};

/** A static export has no server, so in production the host does this routing. See ADR 1. */
const development: NextConfig = {
  ...shared,
  // Phones on the same network, which reach this computer by its address.
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*', '*.local'],
  rewrites: () =>
    Promise.resolve({
      // Any app, by name: a list would be read only once, and miss apps added while this runs.
      beforeFiles: [
        {
          source: '/:path((?!_next|__nextjs|brand/).*)',
          has: [{ type: 'host', value: '(?<app>[a-z]+)\\.localhost' }],
          destination: '/:app/:path',
        },
        // And then a room in it, by its code.
        {
          source: '/:app([a-z]+)/:code([b-df-hj-np-tv-zB-DF-HJ-NP-TV-Z2-9]{6})',
          destination: '/:app',
        },
      ],
      afterFiles: [],
      fallback: [],
    }),
};

export default function config(phase: string): NextConfig {
  return phase === PHASE_DEVELOPMENT_SERVER ? development : { ...shared, output: 'export' };
}
