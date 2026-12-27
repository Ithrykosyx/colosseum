import { SIGIL_ICONS } from '@colosseum/ui/icons/triviaIcons';
import styles from '@/trivia/Trivia.module.css';

/** The sign and color a player goes by at this table. */
export function Sigil({ of, size = 22 }: { of: number; size?: number }) {
  const Icon = SIGIL_ICONS[of] ?? SIGIL_ICONS[0];
  return (
    <span className={styles.sigil} data-sigil={of}>
      <Icon size={size} />
    </span>
  );
}
