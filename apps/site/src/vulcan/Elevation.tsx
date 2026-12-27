import { memo, useMemo, type ReactNode } from 'react';
import type { Block, Kind } from '@/vulcan/engine/blocks';
import { profileOf, reachOf } from '@/vulcan/engine/shapes';

const COLORS: Record<Kind, readonly [fill: string, line: string]> = {
  timber: ['#c08a52', '#6b4520'],
  marble: ['#efe9dc', '#8f8a80'],
  iron: ['#8a90a0', '#454a58'],
  concrete: ['#a5a197', '#4f4c47'],
  bronze: ['#dc9a48', '#75460f'],
  keystone: ['#a8475c', '#4f1a28'],
  fire: ['#c4532c', '#4f1a0c'],
  gold: ['#ffcf4a', '#7a4a05'],
  laurel: ['#8b46b0', '#f0c052'],
  gorgon: ['#7fb06a', '#23401f'],
  mist: ['#d5ecf6', '#9cc6da'],
  eagle: ['#f0b93a', '#75460f'],
  hearth: ['#ff9a3a', '#7a3208'],
  adamant: ['#56526f', '#2b2840'],
};

/** Sines and the like differ in their last digits between the server and the browser. */
const round = (value: number) => Math.round(value * 1000) / 1000;

function Part({ block }: { block: Block }): ReactNode {
  const { kind, shape, size, turn } = block;
  const [x, y] = [round(block.at[0]), round(block.at[1])];
  const [half, up] = [round(reachOf(block)[0]), round(block.size[1] / 2)];
  const [fill, stroke] = COLORS[kind];
  const paint = { fill, stroke, strokeWidth: 0.07, opacity: kind === 'mist' ? 0.6 : 1 };
  const isSide = Math.round(turn / 90) % 2 !== 0;
  const profile = isSide ? null : profileOf(shape, size);
  if (profile) {
    const flip = turn === 180 ? -1 : 1;
    const points = profile
      .map(([dx, dy]) => `${round(x + dx * flip)},${round(-(y + dy))}`)
      .join(' ');
    return <polygon points={points} {...paint} strokeLinejoin="round" />;
  }
  if (shape === 'dome') {
    const base = round(up - y);
    return (
      <path
        d={`M${round(x - half)} ${base}A${half} ${up * 2} 0 0 1 ${x + half} ${base}Z`}
        {...paint}
      />
    );
  }
  return (
    <rect
      x={round(x - half)}
      y={round(-(y + up))}
      width={round(half * 2)}
      height={round(up * 2)}
      rx={kind === 'fire' || kind === 'hearth' ? round(half * 0.5) : 0.04}
      {...paint}
    />
  );
}

/** What a tower looks like from the front, drawn from the blocks it is built of. */
export const Elevation = memo(function Elevation({
  make,
  least = 9,
}: {
  make: () => readonly Block[];
  /** The least it shows, in meters across, so that small towers look small. */
  least?: number;
}) {
  const { blocks, wide, tall } = useMemo(() => {
    const made = make();
    const reach = made.map((each) => [
      Math.abs(each.at[0]) + reachOf(each)[0],
      each.at[1] + each.size[1] / 2,
    ]);
    return {
      // The nearest last, over the others.
      blocks: made.toSorted((a, b) => a.at[2] - b.at[2]),
      wide: Math.max(least, ...reach.map(([across = 0]) => across * 2 + 1)),
      tall: Math.max(least * 0.8, ...reach.map(([, high = 0]) => high + 0.6)),
    };
  }, [make, least]);
  return (
    <svg
      viewBox={[-wide / 2, -tall, wide, tall].map(round).join(' ')}
      preserveAspectRatio="xMidYMax meet"
      width="100%"
      height="100%"
      aria-hidden="true"
      focusable="false"
    >
      {blocks.map((block, index) => (
        <Part key={index} block={block} />
      ))}
    </svg>
  );
});
