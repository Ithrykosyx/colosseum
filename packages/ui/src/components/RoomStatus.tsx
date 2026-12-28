import { useEffect, useState } from 'react';
import { useTranslations } from 'use-intl';
import { isRefused, type LinkState } from '@colosseum/core/rooms';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';

/** Longer than it takes to find a room that is there. */
const SLOW_MS = 12_000;

/** What keeps someone from the room they are in, or on their way to. Nothing if all is well. */
export function RoomStatus({ code, link }: { code: string; link: LinkState }) {
  const t = useTranslations('rooms');
  if (link === 'open') return null;
  if (link === 'joining') return <Knocking code={code} />;
  return <StatusMessage tone="danger">{t(isRefused(link) ? link : 'lost')}</StatusMessage>;
}

function Knocking({ code }: { code: string }) {
  const t = useTranslations('rooms');
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return isSlow ? (
    <StatusMessage tone="danger">{t('notFound', { code })}</StatusMessage>
  ) : (
    <StatusMessage tone="info">{t('knocking', { code })}</StatusMessage>
  );
}
