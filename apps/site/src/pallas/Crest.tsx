import { SignIcon, type SignOf } from '@colosseum/ui/icons/pallasIcons';
import styles from '@/pallas/Pallas.module.css';

/** The color and sign a player goes by, or those of the Grey. */
export function Crest({ patron, size = 24 }: { patron: SignOf; size?: number }) {
  return (
    <span className={styles.crest} data-patron={patron}>
      <SignIcon of={patron} size={size} />
    </span>
  );
}
