/** From cold iron to white heat. Each step is also lighter, so it can be told without color. */
export const HEAT_STOPS = [
  [0, '#4a1512'],
  [0.3, '#b8260f'],
  [0.55, '#ef621a'],
  [0.8, '#ffbf47'],
  [1, '#fff8de'],
] as const;

export const HEAT_GRADIENT = `linear-gradient(to right, ${HEAT_STOPS.map(
  ([at, color]) => `${color} ${at * 100}%`,
).join(', ')})`;
