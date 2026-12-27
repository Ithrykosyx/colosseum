export interface Point {
  x: number;
  y: number;
}
export type Triple<P> = [P, P, P];

interface Vertex<P> {
  index: number;
  /** Null for the three corners of the triangle that starts the search. */
  point: P | null;
  x: number;
  y: number;
}
interface Circled<P> {
  corners: Triple<Vertex<P>>;
  x: number;
  y: number;
  radiusSquared: number;
}

function circle<P>(a: Vertex<P>, b: Vertex<P>, c: Vertex<P>): Circled<P> {
  const corners: Triple<Vertex<P>> = [a, b, c];
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-9) return { corners, x: 0, y: 0, radiusSquared: -1 };
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  const x = (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d;
  const y = (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d;
  const dx = a.x - x;
  const dy = a.y - y;
  return { corners, x, y, radiusSquared: dx * dx + dy * dy };
}

/** Bowyer-Watson triangulation. Quadratic, so callers must limit how many points they pass. */
export function delaunay<P extends Point>(points: readonly P[]): Triple<P>[] {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const middleX = (minX + maxX) / 2;
  const middleY = (minY + maxY) / 2;
  const count = points.length;
  const outer = (offset: number, x: number, y: number): Vertex<P> => ({
    index: count + offset,
    point: null,
    x: x * span,
    y: y * span,
  });

  let triangles: Circled<P>[] = [circle(outer(0, -20, -1), outer(1, 0, 20), outer(2, 20, -1))];
  points.forEach((point, index) => {
    const vertex = { index, point, x: point.x - middleX, y: point.y - middleY };
    const kept: Circled<P>[] = [];
    const edges = new Map<number, { from: Vertex<P>; to: Vertex<P>; shared: boolean }>();
    const addEdge = (from: Vertex<P>, to: Vertex<P>) => {
      const key = Math.min(from.index, to.index) * (count + 3) + Math.max(from.index, to.index);
      const edge = edges.get(key);
      if (edge) edge.shared = true;
      else edges.set(key, { from, to, shared: false });
    };
    for (const triangle of triangles) {
      const dx = vertex.x - triangle.x;
      const dy = vertex.y - triangle.y;
      if (triangle.radiusSquared > 0 && dx * dx + dy * dy < triangle.radiusSquared) {
        const [a, b, c] = triangle.corners;
        addEdge(a, b);
        addEdge(b, c);
        addEdge(c, a);
      } else {
        kept.push(triangle);
      }
    }
    for (const { from, to, shared } of edges.values()) {
      if (!shared) kept.push(circle(from, to, vertex));
    }
    triangles = kept;
  });

  return triangles.flatMap(({ corners: [a, b, c] }): Triple<P>[] =>
    a.point && b.point && c.point ? [[a.point, b.point, c.point]] : [],
  );
}
