import { useTranslations } from 'use-intl';
import styles from '@/erebus/Erebus.module.css';
import type { MapView } from '@/erebus/game/game';

/** Half the width of what the map covers, in metres. */
const REACH = 38;

/** A raised plan of the caves, centred on the player. It never shows what else is in them. */
export function TactileMap({ areas, marks, at, heading, thread }: MapView) {
  const t = useTranslations('erebus');
  const turn = (Math.atan2(heading.x, -heading.z) * 180) / Math.PI;
  return (
    <figure className={styles.map}>
      <svg
        viewBox={`${at.x - REACH} ${at.z - REACH} ${REACH * 2} ${REACH * 2}`}
        role="img"
        aria-label={t('mapName')}
      >
        {areas.map(({ key, settled, rooms, tunnels }) => (
          <g key={key} data-settled={settled}>
            {rooms.map(({ x, z, radius }) => (
              <circle key={`${x},${z}`} cx={x} cy={z} r={radius} />
            ))}
            {tunnels.map(({ from, to }, index) => (
              <line key={index} x1={from.x} y1={from.z} x2={to.x} y2={to.z} />
            ))}
          </g>
        ))}
        {thread.length > 1 && (
          <polyline
            className={styles.thread}
            points={thread.map(({ x, z }) => `${x},${z}`).join(' ')}
          />
        )}
        <path
          className={styles.here}
          d="M0-2.2 1.5 1.6 0 .8-1.5 1.6Z"
          transform={`translate(${at.x} ${at.z}) rotate(${turn})`}
        />
        {marks.map((mark) => (
          <circle
            key={`${mark.at.x},${mark.at.z}`}
            className={styles.mark}
            data-depth={mark.depth}
            cx={mark.at.x}
            cy={mark.at.z}
            r={0.6 + mark.depth * 0.35}
          />
        ))}
      </svg>
      <figcaption>{t(thread.length > 1 ? 'mapThread' : 'mapHint')}</figcaption>
    </figure>
  );
}
