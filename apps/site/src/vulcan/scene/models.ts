import type { BufferGeometry } from 'three';
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  Vector2,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Block, Kind, Shape as BlockShape, Vec } from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import { profileOf } from '@/vulcan/engine/shapes';
import { split } from '@/vulcan/scene/cracks';
import * as textures from '@/vulcan/scene/textures';

/** The colors of the two sides of a duel. Their banners also have one bar and two. */
const SIDE_COLORS = ['#d8452a', '#2f86c4'] as const;

export const BRONZE = '#b07a3a';
const LOOKS = 4;

type Worked = Exclude<Kind, 'fire' | 'gold' | 'laurel' | 'gorgon' | 'mist' | 'eagle' | 'hearth'>;
/** What blocks cut to a shape are made of. `scale` is how many meters a picture covers. */
const WORKED: Record<
  Worked,
  { map: () => Texture; tone: string; metalness?: number; roughness: number; scale: number }
> = {
  timber: { map: textures.timber, tone: '#fff2df', roughness: 0.85, scale: 2 },
  marble: { map: textures.marble, tone: '#ffffff', roughness: 0.55, scale: 3 },
  iron: { map: textures.metal, tone: '#c3cad8', metalness: 0.7, roughness: 0.45, scale: 2 },
  concrete: { map: textures.concrete, tone: '#e6e2da', roughness: 0.95, scale: 2.4 },
  bronze: { map: textures.metal, tone: '#f0a24a', metalness: 0.75, roughness: 0.3, scale: 2 },
  keystone: { map: textures.marble, tone: '#a8475c', roughness: 0.4, scale: 3 },
  adamant: { map: textures.metal, tone: '#4c4a63', roughness: 0.6, scale: 2 },
};

export const lathe = (points: readonly (readonly [number, number])[], around = 28) =>
  new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    around,
  );

/** Lays a texture over a shape by where each point is, with its length along the longest side. */
function mapped<T extends BufferGeometry>(shape: T, size: Vec, scale: number, shift: number): T {
  const at = shape.getAttribute('position');
  const normal = shape.getAttribute('normal');
  const uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    const facing = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    const out = facing.indexOf(Math.max(...facing));
    const [one, two] = ([0, 1, 2] as const).filter((axis) => axis !== out) as [
      0 | 1 | 2,
      0 | 1 | 2,
    ];
    const [along, across] = size[one] >= size[two] ? [one, two] : [two, one];
    const place = [at.getX(i), at.getY(i), at.getZ(i)];
    uv[i * 2] = nth(place, along) / scale + shift;
    uv[i * 2 + 1] = nth(place, across) / scale + shift * 1.7;
  }
  shape.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return shape;
}

/** Shows the whole of a picture on every side. */
function faced<T extends BufferGeometry>(shape: T, size: Vec): T {
  const at = shape.getAttribute('position');
  const normal = shape.getAttribute('normal');
  const uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i) / size[0], at.getY(i) / size[1], at.getZ(i) / size[2]];
    const facing = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    const out = facing.indexOf(Math.max(...facing));
    const [u, v] =
      out === 0
        ? [-z * Math.sign(normal.getX(i)), y]
        : out === 1
          ? [x, -z * Math.sign(normal.getY(i))]
          : [x * Math.sign(normal.getZ(i)), y];
    uv[i * 2] = u + 0.5;
    uv[i * 2 + 1] = v + 0.5;
  }
  shape.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return shape;
}

/** Something that looks the same all the way through, with the curve of the arch under a haunch. */
function prism(shape: BlockShape, size: Vec): BufferGeometry {
  const [w, , d] = size;
  const profile = profileOf(shape, size) ?? [];
  const outline = new Shape();
  profile.forEach(([x, y], i) => {
    if (!i) outline.moveTo(x, y);
    else if (shape === 'haunch' && i === 2) {
      const [footX, footY] = nth(profile, 1);
      outline.quadraticCurveTo(footX + w * 0.08, footY + (y - footY) * 0.78, x, y);
    } else outline.lineTo(x, y);
  });
  const made = new ExtrudeGeometry(outline, {
    depth: d,
    bevelEnabled: false,
    curveSegments: 8,
  }).translate(0, 0, -d / 2);
  return made;
}

/** Half a ball with rings cut into it, one over another. */
function dome([w, h]: Vec): BufferGeometry {
  const points: [number, number][] = [[0, -h / 2]];
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const [low, high] = [i, i + 1].map((each) => (each / steps) * (Math.PI / 2)) as [
      number,
      number,
    ];
    points.push([(Math.cos(low) * w) / 2, Math.sin(low) * h - h / 2]);
    points.push([(Math.cos(low) * w) / 2 - 0.04, Math.sin(high) * h - h / 2 - 0.05]);
  }
  points.push([0, h / 2]);
  const flat = lathe(points, 32).toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** A drum with its edges taken off, and with flutes if it is part of a column. */
export function drum([w, h, d]: Vec, fluted: boolean): BufferGeometry {
  const [radius, half, edge] = [Math.min(w, d) / 2, h / 2, 0.05];
  const shape = lathe(
    [
      [0, -half],
      [radius - edge, -half],
      [radius, -half + edge],
      [radius, half - edge],
      [radius - edge, half],
      [0, half],
    ],
    fluted ? 40 : 24,
  );
  const at = shape.getAttribute('position');
  if (fluted) {
    for (let i = 0; i < at.count; i++) {
      if (Math.floor(i / 6) % 2) at.setXYZ(i, at.getX(i) * 0.93, at.getY(i), at.getZ(i) * 0.93);
    }
  }
  // A lathe shares its points between the side and the ends, which would round them off.
  const flat = shape.toNonIndexed();
  flat.computeVertexNormals();
  shape.dispose();
  return flat;
}

const EAGLE = (() => {
  const shape = new Shape();
  const right: [number, number][] = [
    [0, 0.36],
    [0.07, 0.34],
    [0.1, 0.26],
    [0.2, 0.3],
    [0.36, 0.42],
    [0.5, 0.44],
    [0.46, 0.3],
    [0.4, 0.16],
    [0.3, 0.04],
    [0.16, -0.02],
    [0.1, -0.1],
    [0.14, -0.24],
    [0, -0.28],
  ];
  right.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  for (const [x, y] of right.toReversed()) shape.lineTo(-x, y);
  return shape;
})();

export const mesh = (shape: BufferGeometry, material: Material, [x, y, z]: Vec = [0, 0, 0]) => {
  const made = new Mesh(shape, material);
  made.position.set(x, y, z);
  return made;
};

export const shaded = <T extends Object3D>(made: T, received = true): T => {
  made.traverse((each) => {
    if (!(each instanceof Mesh)) return;
    each.castShadow = true;
    each.receiveShadow = received;
  });
  return made;
};

/** Makes what stands in the arena. Shapes and materials are shared between what looks alike. */
export class Workshop {
  private readonly shapes = new Map<string, BufferGeometry>();
  private readonly materials = new Map<string, Material>();
  /** Flames, which never hold quite still. */
  readonly flames: Mesh[] = [];

  dispose(): void {
    for (const shape of this.shapes.values()) shape.dispose();
    for (const material of this.materials.values()) {
      if (material instanceof MeshStandardMaterial) material.map?.dispose();
      material.dispose();
    }
  }

  shape(key: string, make: () => BufferGeometry): BufferGeometry {
    const known = this.shapes.get(key);
    if (known) return known;
    const made = make();
    this.shapes.set(key, made);
    return made;
  }

  material<T extends Material>(key: string, make: () => T): T {
    const known = this.materials.get(key);
    if (known) return known as T;
    const made = make();
    this.materials.set(key, made);
    return made;
  }

  /** For a material that changes, which nothing else may share. */
  unique<T extends Material>(made: T): T {
    this.materials.set(`own${this.materials.size}`, made);
    return made;
  }

  metal(color: string): MeshStandardMaterial {
    return this.material(`metal${color}`, () => {
      const map = this.material(
        'metalMap',
        () => new MeshStandardMaterial({ map: textures.metal() }),
      ).map;
      return new MeshStandardMaterial({ color, map, metalness: 0.5, roughness: 0.4 });
    });
  }

  flame(size: number): Mesh {
    const made = mesh(
      this.shape('flame', () =>
        lathe(
          [
            [0, 0],
            [0.3, 0.12],
            [0.34, 0.3],
            [0.2, 0.62],
            [0, 1],
          ],
          10,
        ),
      ),
      this.material('flame', () => new MeshBasicMaterial({ color: '#ffb03a' })),
    );
    made.scale.setScalar(size);
    this.flames.push(made);
    return made;
  }

  /** One of four shades, so that no wall is all one color. */
  stuff(kind: Worked, id: number): MeshStandardMaterial {
    const look = (id * 7) % LOOKS;
    const { map: make, tone, metalness = 0, roughness } = WORKED[kind];
    return this.material(`${kind}${look}`, () => {
      const map = this.material(`map${kind}`, () => new MeshStandardMaterial({ map: make() })).map;
      const color = new Color(tone).multiplyScalar(0.84 + look * 0.055);
      return new MeshStandardMaterial({ map, color, metalness, roughness });
    });
  }

  private worked({ shape, size, kind }: Block & { kind: Worked }, id: number): Mesh {
    const look = id % 3;
    const geometry = this.shape(
      `${shape}${size.map((each) => each.toFixed(2)).join()}${kind}${look}`,
      () => {
        const raw =
          shape === 'drum'
            ? drum(size, kind === 'marble' || kind === 'adamant')
            : shape === 'dome'
              ? dome(size)
              : shape === 'box'
                ? new RoundedBoxGeometry(...size, 2, Math.min(0.06, Math.min(...size) * 0.15))
                : prism(shape, size);
        return mapped(raw, size, WORKED[kind].scale, look * 0.37);
      },
    );
    return mesh(geometry, this.stuff(kind, id));
  }

  /** Splits a block open from where it was struck, or from its middle if nothing struck it. */
  crack(object: Object3D, { size }: Block, id: number, struck: Vec = [0, 0, 0]): void {
    if (!(object instanceof Mesh)) return;
    object.material = this.unique(split(this.stuff('concrete', id).clone(), struck, size, id % 97));
  }

  freeze(object: Object3D, { size, shape }: Block): void {
    const ice = this.material(
      'ice',
      () =>
        new MeshStandardMaterial({
          color: '#bfe6ff',
          transparent: true,
          opacity: 0.62,
          roughness: 0.12,
          metalness: 0.1,
          emissive: '#4a9fd6',
          emissiveIntensity: 0.35,
          flatShading: true,
        }),
    );
    const [w, h, d] = size.map((each) => each + 0.09) as [number, number, number];
    const shell =
      object instanceof Mesh
        ? mesh(object.geometry as BufferGeometry, ice)
        : mesh(
            this.shape(`ice${size.join()}`, () => new BoxGeometry(w, h, d)),
            ice,
          );
    if (object instanceof Mesh) shell.scale.set(w / size[0], h / size[1], d / size[2]);
    object.add(shell);
    // Icicles along the lower edge, which is where they would be.
    if (shape !== 'box' || w < 0.6) return;
    for (let i = 0; i < 4; i++) {
      const drop = mesh(
        this.shape('icicle', () => new ConeGeometry(0.06, 0.36, 5).rotateX(Math.PI)),
        ice,
        [(i / 3 - 0.5) * w * 0.8, -h / 2 - 0.1, (i % 2 ? 1 : -1) * d * 0.46],
      );
      drop.scale.y = 0.6 + ((i * 7) % 5) * 0.2;
      object.add(drop);
    }
  }

  /** Sets a block alight, with flames along the top of it. */
  burn(object: Object3D, [w, h, d]: Vec): void {
    if (object instanceof Mesh) {
      object.material = this.material('char', () => {
        const map = textures.char();
        return new MeshStandardMaterial({
          map,
          roughness: 1,
          emissive: '#ffffff',
          emissiveMap: map,
          emissiveIntensity: 0.6,
        });
      });
    }
    for (const [x, z] of [
      [-0.3, 0.2],
      [0.05, -0.25],
      [0.32, 0.12],
    ] as const) {
      const flame = this.flame(0.55 + Math.abs(x) * 0.6);
      flame.position.set(x * w, h * 0.35, z * d);
      object.add(flame);
    }
  }

  private engraved(kind: 'gold' | 'gorgon' | 'laurel', size: Vec, worth: number): Mesh {
    return mesh(
      this.shape(`${kind}${size.join()}`, () =>
        faced(new RoundedBoxGeometry(...size, 2, 0.07), size),
      ),
      this.material(`${kind}${worth}`, () =>
        kind === 'gold'
          ? new MeshStandardMaterial({
              map: textures.gold(worth),
              metalness: 0.35,
              roughness: 0.35,
              emissive: '#6b3f00',
              emissiveIntensity: 0.35,
            })
          : new MeshStandardMaterial({ map: textures[kind](), roughness: 0.6 }),
      ),
    );
  }

  private pot([w, h]: Vec): Object3D {
    const clay = this.material(
      'clay',
      () => new MeshStandardMaterial({ color: '#a8401f', roughness: 0.6 }),
    );
    const band = this.material(
      'band',
      () => new MeshStandardMaterial({ color: '#1d1512', roughness: 0.6 }),
    );
    const made = new Group();
    const body = mesh(
      this.shape('pot', () =>
        lathe([
          [0, -0.5],
          [0.24, -0.5],
          [0.27, -0.44],
          [0.46, -0.1],
          [0.5, 0.1],
          [0.42, 0.27],
          [0.24, 0.35],
          [0.24, 0.42],
          [0.3, 0.45],
          [0.28, 0.5],
          [0, 0.44],
        ]),
      ),
      clay,
    );
    const stripe = mesh(
      this.shape('stripe', () => new CylinderGeometry(0.507, 0.475, 0.16, 28, 1, true)),
      band,
      [0, 0.05, 0],
    );
    made.add(body, stripe);
    for (let i = 0; i < 4; i++) {
      const sign = mesh(
        this.shape('sign', () => new ConeGeometry(0.07, 0.17, 4)),
        this.material('flame', () => new MeshBasicMaterial({ color: '#ffb03a' })),
      );
      sign.position.set(
        Math.cos((i * Math.PI) / 2) * 0.49,
        0.05,
        Math.sin((i * Math.PI) / 2) * 0.49,
      );
      made.add(sign);
    }
    made.scale.set(w, h, w);
    const wick = this.flame(0.34);
    wick.position.y = 0.44;
    made.add(wick);
    return made;
  }

  private standard([w, h]: Vec, side: number): Object3D {
    const bronze = this.metal('#e2ab4c');
    const color = SIDE_COLORS[side === 0 ? 0 : 1];
    const cloth = this.material(
      `cloth${side}`,
      () => new MeshStandardMaterial({ color, roughness: 0.9, side: DoubleSide }),
    );
    const bar = this.material(
      'bar',
      () => new MeshStandardMaterial({ color: '#fff6df', side: DoubleSide }),
    );
    const made = new Group();
    made.add(
      mesh(
        this.shape('foot', () => new RoundedBoxGeometry(0.7, 0.24, 0.7, 2, 0.04)),
        this.stuff('adamant', 1),
        [0, -h / 2 + 0.12, 0],
      ),
      mesh(
        this.shape('pole', () => new CylinderGeometry(0.045, 0.045, 0.8, 10)),
        bronze,
        [0, -0.05, 0],
      ),
      mesh(
        this.shape('cloth', () => new PlaneGeometry(0.46, 0.4)),
        cloth,
        [0, -0.08, 0.06],
      ),
      mesh(
        this.shape('cloth', () => new PlaneGeometry(0.46, 0.4)),
        cloth,
        [0, -0.08, -0.06],
      ),
    );
    for (let i = 0; i <= side; i++) {
      const y = -0.08 + (side ? 0.08 - i * 0.16 : 0);
      for (const z of [-0.066, 0.066]) {
        made.add(
          mesh(
            this.shape('barShape', () => new PlaneGeometry(0.46, 0.07)),
            bar,
            [0, y, z],
          ),
        );
      }
    }
    const bird = mesh(
      this.shape('eagle', () =>
        new ExtrudeGeometry(EAGLE, {
          depth: 0.07,
          bevelSize: 0.02,
          bevelThickness: 0.03,
          bevelSegments: 2,
        }).translate(0, 0, -0.035),
      ),
      bronze,
      [0, h / 2 - 0.28, 0],
    );
    bird.scale.setScalar(w * 1.15);
    made.add(bird);
    return made;
  }

  brazier([w, h]: Vec): Object3D {
    const made = new Group();
    const bowl = mesh(
      this.shape('bowl', () =>
        lathe([
          [0, -0.5],
          [0.42, -0.5],
          [0.42, -0.42],
          [0.14, -0.3],
          [0.14, -0.1],
          [0.5, 0.18],
          [0.5, 0.3],
          [0.42, 0.3],
          [0.1, 0.05],
          [0, 0.05],
        ]),
      ),
      this.metal('#d9a24a'),
    );
    bowl.scale.set(w, h, w);
    const fire = this.flame(0.85);
    fire.position.y = 0.05;
    made.add(bowl, fire);
    return made;
  }

  /** A block as it looks, around its middle. */
  block(block: Block, id: number): Object3D {
    const { kind, size, worth, side } = block;
    switch (kind) {
      case 'gold':
      case 'gorgon':
      case 'laurel':
        return shaded(this.engraved(kind, size, worth));
      case 'fire':
        return shaded(this.pot(size));
      case 'eagle':
        return shaded(this.standard(size, side));
      case 'hearth':
        return shaded(this.brazier(size));
      case 'mist': {
        const cloud = mesh(
          this.shape(`mist${size.join()}`, () => new RoundedBoxGeometry(...size, 4, 0.2)),
          this.material(
            'mist',
            () =>
              new MeshStandardMaterial({
                color: '#d7ecf5',
                transparent: true,
                opacity: 0.58,
                roughness: 1,
                emissive: '#7fb2c9',
                emissiveIntensity: 0.35,
              }),
          ),
        );
        cloud.castShadow = true;
        return cloud;
      }
      default:
        return shaded(this.worked({ ...block, kind }, id));
    }
  }

  /** One bay of the arcade that surrounds the arena. */
  arch(width: number, height: number): BufferGeometry {
    return this.shape('arch', () => {
      const [half, opening] = [width / 2, width * 0.31];
      const shape = new Shape();
      shape.moveTo(-half, 0).lineTo(half, 0).lineTo(half, height).lineTo(-half, height);
      const hole = new Path();
      hole.moveTo(-opening, 0.01).lineTo(-opening, height * 0.48);
      hole.absarc(0, height * 0.48, opening, Math.PI, 0, true);
      hole.lineTo(opening, 0.01);
      shape.holes.push(hole);
      return new ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false, curveSegments: 10 });
    });
  }
}
