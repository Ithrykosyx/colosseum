import type { ReactNode } from 'react';
import en from '@colosseum/core/messages/en.json';
import { RootDocument } from '@colosseum/ui/components/RootDocument';
import { describeApp } from '@/metadata';

export const metadata = describeApp('hub', en.hub.title, en.hub.tagline);

export default function Layout({ children }: { children: ReactNode }) {
  return <RootDocument app="hub">{children}</RootDocument>;
}
