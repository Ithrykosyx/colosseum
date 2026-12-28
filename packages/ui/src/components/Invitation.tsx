import { useState, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import type { AppId } from '@colosseum/core/apps';
import { Button } from '@colosseum/ui/components/Button';
import styles from '@colosseum/ui/components/Invitation.module.css';
import { InviteIcon } from '@colosseum/ui/icons/icons';

interface InvitationProps {
  app: AppId;
  code: string;
  /** Where others enter the room. Asked for when it is sent. */
  url: () => string;
  /** A dark picture to fill the back, calm where the words are. */
  art: ReactNode;
}

/** The code to say aloud, and a link to send to those who are not in the room. */
export function Invitation({ app, code, url, art }: InvitationProps) {
  const t = useTranslations('rooms');
  const tApps = useTranslations('apps');
  const [isCopied, setCopied] = useState(false);
  const title = t('invitation', { app: tApps(`${app}.name`) });
  const [first, last] = [code.slice(0, code.length / 2), code.slice(code.length / 2)];

  async function invite() {
    try {
      if ('share' in navigator && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title, url: url() });
      } else {
        await navigator.clipboard.writeText(url());
        setCopied(true);
      }
    } catch {
      // Closed without sending, or not allowed: the code is there to be read out.
    }
  }

  return (
    <section className={styles.invitation} aria-label={title}>
      {art}
      <p>{t('code')}</p>
      <strong>
        {first} {last}
      </strong>
      <Button variant="quiet" icon={<InviteIcon size={20} />} onClick={() => void invite()}>
        {t(isCopied ? 'copied' : 'invite')}
      </Button>
    </section>
  );
}
