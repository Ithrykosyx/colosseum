import {
  BoxGeometry,
  BufferGeometry,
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
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type Material,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { wedgeCorners } from '@/vulcan/engine/arena';
import type { Block, Vec } from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import type { Weapon } from '@/vulcan/engine/weapons';
import * as textures from '@/vulcan/scene/textures';

/** The colors of the two sides of a duel. Their banners also have one bar and two. */
const SIDE_COLORS = ['#d8452a', '#2f86c4'] as const;

const BRONZE = '#b07a3a';
const LOOKS = 4;

const lathe = (points: readonly (readonly [number, number])[], around = 28) =>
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

function wedge(size: Vec): BufferGeometry {
  const corners = wedgeCorners(size);
  const order = [0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 0, 3, 5, 0, 5, 2];
  const shape = new BufferGeometry();
  shape.setAttribute(
    'position',
    new Float32BufferAttribute(
      order.flatMap((corner) => [...corners.slice(corner * 3, corner * 3 + 3)]),
      3,
    ),
  );
  shape.computeVertexNormals();
  return shape;
}

/** A drum with its edges taken off, and with flutes if it is part of a column. */
function drum([w, h, d]: Vec, fluted: boolean): BufferGeometry {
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

const mesh = (shape: BufferGeometry, material: Material, [x, y, z]: Vec = [0, 0, 0]) => {
  const made = new Mesh(shape, material);
  made.position.set(x, y, z);
  return made;
};

const shaded = (made: Object3D, received = true) => {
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

  metal(color: string): MeshStandardMaterial {
    return this.material(`metal${color}`, () => {
      const map = this.material(
        'metalMap',
        () => new MeshStandardMaterial({ map: textures.metal() }),
      ).map;
      return new MeshStandardMaterial({ color, map, metalness: 0.5, roughness: 0.4 });
    });
  }

  private flame(size: number): Mesh {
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
  private stuff(kind: 'timber' | 'marble' | 'iron' | 'adamant', id: number): MeshStandardMaterial {
    const look = (id * 7) % LOOKS;
    return this.material(`${kind}${look}`, () => {
      const map = this.material(`${kind}Map`, () => {
        const make =
          kind === 'timber'
            ? textures.timber
            : kind === 'marble'
              ? textures.marble
              : textures.metal;
        return new MeshStandardMaterial({ map: make() });
      }).map;
      const tone = { timber: '#fff2df', marble: '#ffffff', iron: '#c3cad8', adamant: '#4c4a63' }[
        kind
      ];
      return new MeshStandardMaterial({
        map,
        color: new Color(tone).multiplyScalar(0.84 + look * 0.055),
        metalness: kind === 'iron' ? 0.7 : 0,
        roughness: { timber: 0.85, marble: 0.55, iron: 0.45, adamant: 0.6 }[kind],
      });
    });
  }

  private worked(block: Block, id: number): Mesh {
    const { shape, size } = block;
    const kind = block.kind as 'timber' | 'marble' | 'iron' | 'adamant';
    const look = id % 3;
    const geometry = this.shape(
      `${shape}${size.map((each) => each.toFixed(2)).join()}${kind}${look}`,
      () => {
        const raw =
          shape === 'drum'
            ? drum(size, kind === 'marble' || kind === 'adamant')
            : shape === 'wedge'
              ? wedge(size)
              : new RoundedBoxGeometry(...size, 2, Math.min(0.06, Math.min(...size) * 0.15));
        return mapped(raw, size, kind === 'marble' ? 3 : 2, look * 0.37);
      },
    );
    return mesh(geometry, this.stuff(kind, id));
  }

  private engraved(kind: 'gold' | 'gorgon', size: Vec, worth: number): Mesh {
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
          : new MeshStandardMaterial({ map: textures.gorgon(), roughness: 0.7 }),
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

  private brazier([w, h]: Vec): Object3D {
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
        return shaded(this.worked(block, id));
    }
  }

  /** Its head is the part that is hot, which has a material of its own. */
  hammer(): { model: Object3D; head: MeshStandardMaterial } {
    const model = new Group();
    const map = this.metal('#9a9ca3').map;
    const head = this.material(
      `head${this.materials.size}`,
      () => new MeshStandardMaterial({ color: '#8d9099', map, metalness: 0.6, roughness: 0.45 }),
    );
    model.add(
      mesh(
        this.shape('head', () => new RoundedBoxGeometry(0.72, 0.72, 0.62, 3, 0.09)),
        head,
      ),
      mesh(
        this.shape('face', () => new RoundedBoxGeometry(0.84, 0.84, 0.26, 3, 0.07)),
        head,
        [0, 0, 0.42],
      ),
      mesh(
        this.shape('face', () => new RoundedBoxGeometry(0.84, 0.84, 0.26, 3, 0.07)),
        head,
        [0, 0, -0.42],
      ),
      mesh(
        this.shape('haft', () => new CylinderGeometry(0.1, 0.12, 1.5, 12)),
        this.stuff('timber', 0),
        [0, -1, 0],
      ),
      mesh(
        this.shape('knob', () => new SphereGeometry(0.16, 14, 10)),
        this.metal(BRONZE),
        [0, -1.78, 0],
      ),
      mesh(
        this.shape('collar', () => new CylinderGeometry(0.17, 0.17, 0.14, 14)),
        this.metal(BRONZE),
        [0, -0.42, 0],
      ),
    );
    return { model: shaded(model), head };
  }

  moon(radius: number): Object3D {
    const ball = mesh(
      this.shape('ball', () => new SphereGeometry(1, 40, 28)),
      this.material(
        'moon',
        () =>
          new MeshStandardMaterial({
            map: textures.marble(),
            color: '#dfe6ff',
            emissive: '#8fa4e6',
            emissiveIntensity: 0.55,
          }),
      ),
    );
    ball.scale.setScalar(radius);
    return ball;
  }

  arrow(): Object3D {
    const made = new Group();
    const light = this.material('sun', () => new MeshBasicMaterial({ color: '#ffe27a' }));
    const shaft = mesh(
      this.shape('shaft', () => new CylinderGeometry(0.05, 0.05, 1.5, 8).rotateX(Math.PI / 2)),
      light,
      [0, 0, -0.5],
    );
    const tip = mesh(
      this.shape('tip', () => new ConeGeometry(0.17, 0.5, 8).rotateX(Math.PI / 2)),
      light,
      [0, 0, 0.35],
    );
    made.add(shaft, tip);
    return made;
  }

  /** What lies on the anvil for each power, before it is thrown. */
  token(weapon: Exclude<Weapon, 'hammer'>): Object3D {
    if (weapon === 'moon') return this.moon(0.6);
    const made = new Group();
    if (weapon === 'arrows') {
      for (const turn of [-0.35, 0, 0.35]) {
        const arrow = this.arrow();
        arrow.rotation.y = turn;
        arrow.scale.setScalar(0.8);
        made.add(arrow);
      }
    } else if (weapon === 'bolt') {
      const shape = new Shape();
      [
        [0.15, 1],
        [-0.42, 0],
        [-0.05, 0],
        [-0.2, -1],
        [0.45, 0.22],
        [0.05, 0.22],
        [0.42, 1],
      ].forEach(([x = 0, y = 0], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
      made.add(
        mesh(
          this.shape(
            'bolt',
            () =>
              new ExtrudeGeometry(shape, { depth: 0.14, bevelSize: 0.03, bevelThickness: 0.03 }),
          ),
          this.material('sun', () => new MeshBasicMaterial({ color: '#ffe27a' })),
          [0, 0.75, 0],
        ),
      );
    } else {
      const metal = this.metal('#6fb4d6');
      made.add(
        mesh(
          this.shape('staff', () => new CylinderGeometry(0.07, 0.07, 1.9, 10)),
          metal,
          [0, 0.6, 0],
        ),
      );
      made.add(
        mesh(
          this.shape('cross', () => new BoxGeometry(0.95, 0.12, 0.12)),
          metal,
          [0, 1.3, 0],
        ),
      );
      for (const x of [-0.42, 0, 0.42]) {
        made.add(
          mesh(
            this.shape('prong', () => new ConeGeometry(0.11, 0.65, 8)),
            metal,
            [x, x ? 1.62 : 1.78, 0],
          ),
        );
      }
    }
    return shaded(made, false);
  }

  /** The anvil, with its top at nothing, and the column under it that grows with the view. */
  anvil(): { model: Object3D; column: Object3D } {
    const iron = this.material(
      'anvil',
      () =>
        new MeshStandardMaterial({
          color: '#4d5160',
          map: this.metal('#9a9ca3').map,
          metalness: 0.7,
          roughness: 0.4,
        }),
    );
    const model = new Group();
    model.add(
      mesh(
        this.shape('face2', () => new RoundedBoxGeometry(2.1, 0.42, 1, 2, 0.05)),
        iron,
        [0, -0.21, 0],
      ),
      mesh(
        this.shape('waist', () => new CylinderGeometry(0.36, 0.52, 0.5, 4).rotateY(Math.PI / 4)),
        iron,
        [0, -0.62, 0],
      ),
      mesh(
        this.shape('base', () => new RoundedBoxGeometry(1.5, 0.26, 1.1, 2, 0.05)),
        iron,
        [0, -0.95, 0],
      ),
      mesh(
        this.shape('horn', () => new ConeGeometry(0.22, 1.1, 18).rotateZ(-Math.PI / 2)),
        iron,
        [1.5, -0.2, 0],
      ),
      mesh(
        this.shape('capital', () => new RoundedBoxGeometry(2.4, 0.3, 2.4, 2, 0.06)),
        this.stuff('marble', 3),
        [0, -1.23, 0],
      ),
      mesh(
        this.shape('ring', () => new TorusGeometry(0.98, 0.12, 10, 32).rotateX(Math.PI / 2)),
        this.metal(BRONZE),
        [0, -1.45, 0],
      ),
    );
    const column = mesh(
      this.shape('column', () => drum([1.8, 1, 1.8], true).translate(0, -0.5, 0)),
      this.stuff('marble', 2),
    );
    return { model: shaded(model), column: shaded(column) };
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
