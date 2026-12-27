import { seeded, type Random } from '@colosseum/core/random';
import { delaunay, type Point, type Triple } from '@/prometheus/engine/delaunay';

export const SHAPES = ['tri', 'pent', 'hept'] as const;
export type Shape = (typeof SHAPES)[number];

/** Everything that decides where the facets are. Changing anything else only recolors them. */
export interface Geometry {
  width: number;
  height: number;
  seed: number;
  /** From 1 (large facets) to 10 (small). */
  detail: number;
  variety: number;
  irregularity: number;
  shapes: Record<Shape, boolean>;
  /** How many of the possible pentagons and heptagons to form, from 0 to 1. */
  share: number;
}

export interface Facet {
  outline: readonly Point[];
  center: Point;
  /** How brightly it is lit, in standard deviations from the average facet. */
  light: number;
  /** Fixed random offsets in [-1, 1] for stripe edges, color and the split between flags. */
  jitter: { edge: number; color: number; split: number };
}

export interface Mesh {
  width: number;
  height: number;
  /** In drawing order. */
  facets: Facet[];
}

interface Vertex extends Point {
  height: number;
}
interface Triangle extends Facet {
  corners: Triple<Vertex>;
}

/** Triangulating is quadratic, so this is where it stops feeling instant. */
const MAX_POINTS = 3800;
const MARGIN = 5;
const LARGEST_CELL = 8;
const LIGHT = { x: -0.45, y: -0.55, z: 0.7 };
/** Radians a merged outline may turn inwards before it stops reading as one shape. */
const MAX_DENT = 0.45;

function smallestCell({ width, height, detail }: Geometry): number {
  let cell = Math.min(width, height) / (2.5 + detail * 1.5);
  // Long, thin images would run out of points and leave part of the canvas bare.
  const reach = 2 * (MARGIN + 1);
  while (((width + reach * cell) * (height + reach * cell)) / cell ** 2 > MAX_POINTS) cell *= 1.02;
  return cell;
}

/** Splits a grid of large cells at random, which mixes facets of several sizes. */
function scatter(geometry: Geometry, cell: number, random: Random): Point[] {
  const { width, height, variety, irregularity } = geometry;
  const margin = cell * MARGIN;
  const largest = cell * LARGEST_CELL;
  const splitChance = 1 - 0.75 * variety;
  const points: Point[] = [];
  const place = (start: number, size: number) =>
    start + size / 2 + (random() - 0.5) * size * irregularity + (random() - 0.5) * cell * 0.02;

  function divide(x: number, y: number, size: number) {
    if (x > width + margin || x + size < -margin) return;
    if (y > height + margin || y + size < -margin) return;
    if (size > cell * 1.01 && (size > cell * 4.01 || random() < splitChance)) {
      const half = size / 2;
      divide(x, y, half);
      divide(x + half, y, half);
      divide(x, y + half, half);
      divide(x + half, y + half, half);
    } else {
      points.push({ x: place(x, size), y: place(y, size) });
    }
  }

  const startX = -margin - random() * largest;
  const startY = -margin - random() * largest;
  for (let y = startY; y < height + margin; y += largest) {
    for (let x = startX; x < width + margin; x += largest) divide(x, y, largest);
  }
  return points;
}

/** How directly the light falls on a triangle whose corners are raised to their heights. */
function lighting([a, b, c]: Triple<Vertex>, relief: number): number {
  const u = { x: b.x - a.x, y: b.y - a.y, z: (b.height - a.height) * relief };
  const v = { x: c.x - a.x, y: c.y - a.y, z: (c.height - a.height) * relief };
  const n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
  const facing = n.z < 0 ? -1 : 1;
  const strength = Math.hypot(LIGHT.x, LIGHT.y, LIGHT.z) * (Math.hypot(n.x, n.y, n.z) || 1);
  return (facing * (n.x * LIGHT.x + n.y * LIGHT.y + n.z * LIGHT.z)) / strength;
}

function standardizeLight(facets: Facet[]): void {
  const count = facets.length || 1;
  const mean = facets.reduce((sum, { light }) => sum + light, 0) / count;
  const variance = facets.reduce((sum, { light }) => sum + (light - mean) ** 2, 0) / count;
  const deviation = Math.sqrt(variance) || 1;
  for (const facet of facets) facet.light = (facet.light - mean) / deviation;
}

function rollJitter(random: Random): Facet['jitter'] {
  return { edge: random() * 2 - 1, color: random() * 2 - 1, split: random() * 2 - 1 };
}

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]] as [T, T];
  }
  return result;
}

function sides(outline: readonly Point[]): { from: Point; to: Point }[] {
  return outline.map((from, i) => ({ from, to: outline[(i + 1) % outline.length] ?? from }));
}

/** The outline left when the triangles around a point are merged, or null if it is not one ring. */
function ringAround(center: Vertex, triangles: readonly Triangle[]): Vertex[] | null {
  const uses = new Map<Vertex, number>();
  for (const { corners } of triangles) {
    for (const corner of corners) {
      if (corner !== center) uses.set(corner, (uses.get(corner) ?? 0) + 1);
    }
  }
  if (uses.size !== triangles.length || [...uses.values()].some((count) => count !== 2)) {
    return null;
  }
  const angle = (p: Point) => Math.atan2(p.y - center.y, p.x - center.x);
  return [...uses.keys()].sort((a, b) => angle(a) - angle(b));
}

function isNearlyConvex(outline: readonly Point[]): boolean {
  const turns = sides(outline).map(({ from, to }) => ({ x: to.x - from.x, y: to.y - from.y }));
  return turns.every((a, i) => {
    const b = turns[(i + 1) % turns.length] ?? a;
    return Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y) >= -MAX_DENT;
  });
}

function area(outline: readonly Point[]): number {
  return (
    Math.abs(sides(outline).reduce((sum, { from, to }) => sum + from.x * to.y - to.x * from.y, 0)) /
    2
  );
}

/** A pentagon or heptagon large enough to hide a triangle, stretched along its longest side. */
function plateOver(corners: Triple<Vertex>, sideCount: number, random: Random): Point[] {
  let longest = 0;
  let along: Point = { x: 1, y: 0 };
  for (const { from, to } of sides(corners)) {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length > longest) {
      longest = length;
      along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
    }
  }
  const across = { x: -along.y, y: along.x };
  const extent = (axis: Point) => {
    const reach = corners.map((p) => p.x * axis.x + p.y * axis.y);
    const [low, high] = [Math.min(...reach), Math.max(...reach)];
    return { middle: (low + high) / 2, radius: ((high - low) / 2) * Math.SQRT2 };
  };
  const u = extent(along);
  const v = extent(across);
  const scale = 1.04 / Math.cos(Math.PI / sideCount);
  const turn = random() * Math.PI * 2;
  return Array.from({ length: sideCount }, (_, k) => {
    const angle = turn + (k * 2 * Math.PI) / sideCount;
    const pu = u.middle + Math.cos(angle) * u.radius * scale * (1 + 0.08 * random());
    const pv =
      v.middle +
      Math.sin(angle) * Math.max(v.radius, u.radius * 0.45) * scale * (1 + 0.08 * random());
    return { x: along.x * pu + across.x * pv, y: along.y * pu + across.y * pv };
  });
}

function triangulate(
  geometry: Geometry,
  random: Random,
): { vertices: Vertex[]; triangles: Triangle[] } {
  const cell = smallestCell(geometry);
  const vertices = scatter(geometry, cell, random).map((p) => ({ ...p, height: random() }));
  const triangles = delaunay(vertices).map((corners): Triangle => {
    const [a, b, c] = corners;
    return {
      corners,
      outline: corners,
      center: { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 },
      light: lighting(corners, cell * 1.6),
      jitter: rollJitter(random),
    };
  });
  standardizeLight(triangles);
  return { vertices, triangles };
}

/** The same geometry always gives the same mesh: every random choice comes from the seed. */
export function buildMesh(geometry: Geometry): Mesh {
  const { width, height, shapes, share } = geometry;
  const random = seeded(geometry.seed * 7919 + 13);
  const { vertices, triangles } = triangulate(geometry, random);
  const facets: Facet[] = [];
  const merged = new Set<Triangle>();

  // A point touched by exactly five triangles can become a pentagon, and by seven a heptagon.
  const around = new Map<Vertex, Triangle[]>(vertices.map((vertex) => [vertex, []]));
  for (const triangle of triangles) {
    for (const corner of triangle.corners) around.get(corner)?.push(triangle);
  }
  for (const vertex of shapes.pent || shapes.hept ? shuffled(vertices, random) : []) {
    const group = around.get(vertex) ?? [];
    const shape = group.length === 5 ? 'pent' : group.length === 7 ? 'hept' : null;
    if (!shape || !shapes[shape]) continue;
    if (random() > share || group.some((triangle) => merged.has(triangle))) continue;
    const outline = ringAround(vertex, group);
    if (!outline || !isNearlyConvex(outline)) continue;
    const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / group.length;
    facets.push({
      outline,
      center: { x: average(outline.map((p) => p.x)), y: average(outline.map((p) => p.y)) },
      light: average(group.map((triangle) => triangle.light)),
      jitter: rollJitter(random),
    });
    for (const triangle of group) merged.add(triangle);
  }

  // Without triangles, overlapping plates fill what is left, underneath and largest first.
  const plateShapes = (['pent', 'hept'] as const).filter((shape) => shapes[shape]);
  const plates: Facet[] = [];
  for (const triangle of triangles) {
    if (merged.has(triangle)) continue;
    const shape = shapes.tri ? undefined : plateShapes[Math.floor(random() * plateShapes.length)];
    if (shape) {
      const outline = plateOver(triangle.corners, shape === 'pent' ? 5 : 7, random);
      plates.push({ ...triangle, outline });
    } else {
      facets.push(triangle);
    }
  }
  standardizeLight(facets);
  const sized = plates.map((plate) => ({ plate, size: area(plate.outline) }));
  sized.sort((a, b) => b.size - a.size);
  return { width, height, facets: [...sized.map(({ plate }) => plate), ...facets] };
}
