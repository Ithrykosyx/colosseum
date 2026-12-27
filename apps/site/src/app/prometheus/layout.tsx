import type { ReactNode } from 'react';
import en from '@colosseum/core/messages/en.json';
import { RootDocument } from '@colosseum/ui/components/RootDocument';
import { describeApp } from '@/metadata';

export const metadata = describeApp(
  'prometheus',
  en.apps.prometheus.name,
  en.apps.prometheus.tagline,
);

export default function Layout({ children }: { children: ReactNode }) {
  return <RootDocument app="prometheus">{children}</RootDocument>;
}
