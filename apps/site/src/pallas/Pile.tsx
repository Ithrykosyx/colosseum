import type { CSSProperties } from 'react';
import { useTranslations } from 'use-intl';
import { useTip } from '@colosseum/ui/hooks/useTip';
import type { Design, Mode } from '@/pallas/engine/tiles';
import styles from '@/pallas/Pallas.module.css';
import { HEXAGON, TempleMark, TileArt } from '@/pallas/TileArt';

/** How many backs are seen under the top one, at most. */
const THICKNESS = 5;

interface PileProps {
  left: number;
  /** Whose turn the drawn tile belongs to. */
  player: number;
  drawn: Design | null;
  /** How many sides the drawn tile has been turned, all in all. */
  spun: number;
  /** On chaos tiles the animals are turned over along with the land. */
  mode: Mode;
  /** Null when there is nothing to draw now, or it is for someone else to do. */
  onDraw: (() => void) | null;
}

/** The tiles still to be laid, and the one that was just turned over. */
export function Pile({ left, player, drawn, spun, mode, onDraw }: PileProps) {
  const t = useTranslations('pallas');
  const { handlers, tip } = useTip(null, onDraw ? t('help.draw') : undefined);
  if (left === 0 && !drawn) return null;
  return (
    <div className={styles.pile}>
      {drawn && (
        // Another tile is another element, so that it slides out as well.
        <div key={`${player} ${drawn.lands.join()}`} className={styles.reveal}>
          <TileBack />
          <svg viewBox="-64 -64 128 128" aria-hidden="true">
            <g className={styles.spun} style={{ '--spin': `${spun * 60}deg` } as CSSProperties}>
              <TileArt lands={drawn.lands} isUpright={mode !== 'chaos'} />
            </g>
            {drawn.temple && <TempleMark />}
          </svg>
        </div>
      )}
      <button
        type="button"
        className={styles.stack}
        disabled={!onDraw}
        onClick={() => onDraw?.()}
        {...handlers}
      >
        {Array.from({ length: Math.min(Math.ceil(left / 8), THICKNESS) }, (_, index) => (
          <span key={index} style={{ '--nth': index } as CSSProperties}>
            <TileBack />
          </span>
        ))}
        <strong>{onDraw ? t('draw') : t('tilesLeft', { count: left })}</strong>
      </button>
      {tip}
    </div>
  );
}

function TileBack() {
  return (
    <svg className={styles.back} viewBox="-64 -64 128 128" aria-hidden="true">
      <path d={HEXAGON} />
      <path d={HEXAGON} transform="scale(.8)" />
      <path d="M-22 18V-14L0-28 22-14V18M-12 18V-8M0 18V-10M12 18V-8M-28 18H28M-26-14H26" />
    </svg>
  );
}
