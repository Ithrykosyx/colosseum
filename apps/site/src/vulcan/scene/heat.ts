import { Color, type MeshStandardMaterial } from 'three';
import { nth } from '@/vulcan/engine/lists';

/** From cold iron to white heat. Each step is also lighter, so it can be told without color. */
const HEAT_STOPS = [
  [0, '#4a1512'],
  [0.3, '#b8260f'],
  [0.55, '#ef621a'],
  [0.8, '#ffbf47'],
  [1, '#fff8de'],
] as const;

const stops = HEAT_STOPS.map(([at, color]) => ({ at, color: new Color(color) }));
const COLD = new Color('#8d9099');

function heatColor(heat: number, into: Color): Color {
  const next = stops.findIndex(({ at }) => at >= heat);
  if (next <= 0) return into.copy(nth(stops, 0).color);
  const [low, high] = [nth(stops, next - 1), nth(stops, next)];
  return into.lerpColors(low.color, high.color, (heat - low.at) / (high.at - low.at));
}

/** Iron gives off light of its own, and shows less of what falls on it, the hotter it is. */
export function heatGlow(head: MeshStandardMaterial, heat: number): void {
  heatColor(heat, head.emissive);
  head.emissiveIntensity = heat ? 0.35 + heat * 0.75 : 0;
  head.color.copy(COLD).multiplyScalar(1 - Math.min(1, heat * 1.6) * 0.9);
}
