import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import en from '@colosseum/core/messages/en.json';
import { HIDDEN } from '@/metadata';

export const metadata: Metadata = { title: en.hub.title, robots: HIDDEN };

/** Deliberately bare: this page is only ever a hidden frame. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
