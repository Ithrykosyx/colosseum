import { memo, type ReactNode } from 'react';
import { cornerKey, cornerPlace, SIDES, wrap } from '@/pallas/engine/hex';
import { isWalled, LANDS, type Land } from '@/pallas/engine/tiles';
import styles from '@/pallas/Pallas.module.css';

/** From the middle of a hexagon to its corners. */
export const SIZE = 60;
export const scaled = ({ x, y }: { x: number; y: number }) => ({ x: x * SIZE, y: y * SIZE });

const CORNERS = SIDES.map((corner) => scaled(cornerPlace(cornerKey({ q: 0, r: 0 }, corner))));
const corner = (index: number) => CORNERS[wrap(index)] ?? { x: 0, y: 0 };
export const point = ({ x, y }: { x: number; y: number }) => `${x.toFixed(1)} ${y.toFixed(1)}`;
export const HEXAGON = `M${CORNERS.map(point).join('L')}Z`;

/** Where something stands in one of the six areas, measured from the middle of the tile. */
function standing(side: number, out = 0.68) {
  const [a, b] = [corner(side), corner(side + 1)];
  return { x: ((a.x + b.x) / 2) * out, y: ((a.y + b.y) / 2) * out };
}

/** One area as a plain sixth of the tile. */
const sector = (side: number) => `M0 0L${[side, side + 1].map(corner).map(point).join('L')}Z`;

/** Along both ends of each walled land, straight from the middle to a corner. */
const wallsOf = (lands: readonly Land[]) =>
  SIDES.flatMap((side) => {
    const [before, land] = [lands[wrap(side - 1)], lands[side]];
    if (!before || !land || before === land) return [];
    const walled = [land, before].find(isWalled);
    return walled ? [{ corner: side, land: walled }] : [];
  });

const SYMBOLS: Record<Land, ReactNode> = {
  forest: (
    <>
      <path d="M-6 8V4M6 9V5" stroke="#3a2a1a" strokeWidth="2" />
      <path d="M-6-11C-2-6-1 1-6 5-11 1-10-6-6-11Z" fill="#4c8a55" />
      <path d="M6-8C10-3 11 3 6 7 1 3 2-3 6-8Z" fill="#6aa36a" />
    </>
  ),
  quarry: (
    <g stroke="#4b5058" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M-11 8V0H-1V8ZM1 8V-2H11V8Z" fill="#c9cdd4" />
      <path d="M-6 0V-8H5V-2H1V0Z" fill="#e4e6ea" />
    </g>
  ),
  pasture: (
    <>
      <path d="M-5 5V9M3 5V9" stroke="#4a4436" strokeWidth="1.8" />
      <ellipse cx="-1" cy="1" rx="8" ry="5.5" fill="#fbf7ea" stroke="#8b8570" />
      <circle cx="8" cy="-2" r="3" fill="#4a4436" />
    </>
  ),
  farm: (
    <g stroke="#9a6f1c" strokeWidth="1.8" strokeLinecap="round" fill="none">
      <path d="M-8 9V-5M0 9V-9M8 9V-5" />
      <path d="M-11-3l3 3 3-3M-3-7l3 3 3-3M5-3l3 3 3-3M-11 2l3 3 3-3M-3-2l3 3 3-3M5 2l3 3 3-3" />
    </g>
  ),
};

/** A land on its own, for a list. */
export function LandIcon({ land, size = 28 }: { land: Land; size?: number }) {
  return (
    <svg
      className={styles.landIcon}
      width={size}
      height={size}
      viewBox="-15 -15 30 30"
      aria-hidden="true"
    >
      <rect x="-15" y="-15" width="30" height="30" rx="6" data-land={land} />
      {SYMBOLS[land]}
    </svg>
  );
}

export function TempleMark() {
  return <path className={styles.temple} d="M-17 14V10H-14V-3H-17V-7L0-17 17-7V-3H14V10H17V14Z" />;
}

/** The ground of a tile, without anything that was put on it. */
export const TileArt = memo(function TileArt({
  lands,
  isUpright,
}: {
  lands: readonly Land[];
  /** Whether what stands on it stays upright however the tile is turned. */
  isUpright: boolean;
}) {
  return (
    <g className={styles.tile}>
      {LANDS.map((land) => {
        const path = SIDES.filter((side) => lands[side] === land).map(sector);
        return (
          path.length > 0 && <path key={land} d={path.join('')} data-land={land} data-ground />
        );
      })}
      {wallsOf(lands).map((wall) => (
        <path
          key={wall.corner}
          d={`M0 0L${point(corner(wall.corner))}`}
          className={styles.wall}
          data-land={wall.land}
        />
      ))}
      {SIDES.map((side) => {
        const land = lands[side];
        const { x, y } = standing(side, 0.74);
        return (
          land && (
            <g key={side} transform={`translate(${x} ${y})`}>
              <g className={isUpright ? styles.upright : undefined}>{SYMBOLS[land]}</g>
            </g>
          )
        );
      })}
      <path d={HEXAGON} className={styles.rim} />
    </g>
  );
});
