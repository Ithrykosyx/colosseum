import {
  AdditiveBlending,
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Vec } from '@/vulcan/engine/blocks';
import { MISSILES, type Weapon } from '@/vulcan/engine/weapons';
import { anvilBody, anvilFoot } from '@/vulcan/scene/anvil';
import type { Effects } from '@/vulcan/scene/effects';
import { heatGlow } from '@/vulcan/scene/heat';
import { BRONZE, drum, mesh, shaded, type Workshop } from '@/vulcan/scene/models';
import { NOISE } from '@/vulcan/scene/noise';
import { gorgon, moon as moonMap, spark } from '@/vulcan/scene/textures';

/** Something held ready. Forward is away from whoever holds it, along -z. */
export interface Arm {
  model: Object3D;
  /** Shows how much it has been charged, which is nothing while it only lies ready. */
  dress: (charge: number, time: number) => void;
  /** What flies around it for a frame of being charged. `at` is where it is. */
  spray: (effects: Effects, at: Vec, charge: number) => void;
}

/** Something thrown. `live` moves what moves on it. */
export interface Flight {
  weapon: Weapon;
  model: Object3D;
  trail: string;
  /** Its own turning takes the place of how the physics engine turns it. */
  upright: boolean;
  live?: (time: number) => void;
}

type Outline = readonly (readonly [number, number])[];

const outlineOf = (points: Outline): Shape => {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  return shape;
};
const both = (right: Outline): Outline => [
  ...right,
  ...right.toReversed().map(([x, y]) => [-x, y] as const),
];

const BOLT: Outline = [
  [0.15, 1],
  [-0.42, 0],
  [-0.05, 0],
  [-0.2, -1],
  [0.45, 0.22],
  [0.05, 0.22],
  [0.42, 1],
];
/**
 * Weather that wraps around the moon, as layers of a sphere. `far` is the radius of each, `cover`
 * how much of the sky it hides and `pace` how fast it drifts, always the same way.
 */
const WEATHER = [
  { far: 1.025, seed: 3.1, cover: 0.52, pace: 0.1, dark: '#1a2048', pale: '#7682b8' },
  { far: 1.12, seed: 11.7, cover: 0.42, pace: 0.17, dark: '#070a1e', pale: '#46508a' },
] as const;

const CLOUD_SHADER = {
  vertexShader: `varying vec3 vAt; varying float vFacing;
    void main() {
      vAt = position;
      vec4 seen = modelViewMatrix * vec4(position, 1.0);
      vFacing = dot(normalize(normalMatrix * normal), normalize(-seen.xyz));
      gl_Position = projectionMatrix * seen;
    }`,
  // Noise in space and not on a map, so that it has no seam and does not pinch at the poles.
  fragmentShader: `varying vec3 vAt; varying float vFacing;
    uniform float turn; uniform float seed; uniform float cover; uniform vec3 dark; uniform vec3 pale;
    ${NOISE}
    float billow(vec3 p) {
      float sum = 0.0; float part = 0.5;
      for (int i = 0; i < 5; i++) { sum += part * noise(p); p = p * 2.03 + 7.1; part *= 0.5; }
      return sum;
    }
    void main() {
      float c = cos(turn); float s = sin(turn);
      vec3 p = vec3(c * vAt.x - s * vAt.z, vAt.y, s * vAt.x + c * vAt.z);
      p = p * vec3(1.7, 3.4, 1.7) + seed;
      // Bent by more of itself, which is what curls it.
      vec3 bent = p + 1.5 * vec3(billow(p + 4.0), 0.6 * billow(p + 9.0), billow(p + 15.0));
      float thick = billow(bent);
      float edge = 0.72 - cover * 0.5;
      float cloud = smoothstep(edge, edge + 0.2, thick);
      float shade = smoothstep(0.32, 0.66, billow(bent * 1.7 + 21.0));
      vec3 color = mix(dark, pale, shade);
      // It thins out toward the rim, so that the sphere it lies on has no edge.
      gl_FragColor = vec4(color, cloud * 0.88 * smoothstep(0.04, 0.42, vFacing));
      #include <colorspace_fragment>
    }`,
};

const random = Math.random;
const near = ([x, y, z]: Vec, far: number): Vec => [
  x + (random() - 0.5) * far * 2,
  y + (random() - 0.5) * far * 2,
  z + (random() - 0.5) * far * 2,
];

/** Everything that can be held and thrown: his hammer, and what each god lends him. */
export class Armory {
  private readonly shop: Workshop;
  private readonly glow = spark();
  private readonly face = gorgon();

  constructor(shop: Workshop) {
    this.shop = shop;
  }

  dispose(): void {
    this.glow.dispose();
    this.face.dispose();
  }

  arm(weapon: Weapon): Arm {
    return this[weapon]();
  }

  flight(weapon: Weapon, heat: number): Flight {
    return { weapon, ...this.thrown(weapon, heat) };
  }

  private thrown(weapon: Weapon, heat: number): Omit<Flight, 'weapon'> {
    const { shop } = this;
    switch (weapon) {
      case 'moon': {
        const model = new Group();
        const { body, spin } = this.fullMoon(MISSILES.moon.radius);
        model.add(body);
        return {
          model,
          trail: '#a9bcff',
          upright: true,
          live: (time) => {
            spin(time, 2.4);
          },
        };
      }
      case 'arrows':
        return { model: this.arrow(), trail: '#ffe27a', upright: false };
      case 'spear':
        return { model: this.lance(), trail: '#ffe9ad', upright: false };
      case 'feathers': {
        const model = new Group();
        const feather = this.feather();
        feather.scale.setScalar(0.8);
        feather.rotation.x = -Math.PI / 2;
        model.add(feather);
        return { model, trail: '#58d0b4', upright: false };
      }
      case 'ember': {
        const flame = shop.flame(1.5);
        flame.rotation.x = Math.PI / 2;
        const model = new Group();
        model.add(flame, this.halo('#ff8a2a', 2.6));
        return { model, trail: '#ff8a2a', upright: false };
      }
      case 'winter': {
        const model = new Group();
        const flake = this.flake();
        flake.scale.setScalar(0.75);
        model.add(flake, this.halo('#8fd0ff', 2.4));
        return {
          model,
          trail: '#d4f0ff',
          upright: true,
          live: (time) => {
            flake.rotation.z = time * 5;
          },
        };
      }
      default: {
        const { model, head } = this.maul();
        heatGlow(head, heat);
        return { model, trail: '#ff8a2a', upright: false };
      }
    }
  }

  private halo(color: string, size: number): Sprite {
    const made = new Sprite(
      this.shop.material(
        `halo${color}`,
        () =>
          new SpriteMaterial({
            map: this.glow,
            color,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
            blending: AdditiveBlending,
          }),
      ),
    );
    made.scale.setScalar(size);
    return made;
  }

  /** Its head is the part that is hot, which has a material of its own. */
  private maul(): { model: Group; head: MeshStandardMaterial } {
    const { shop } = this;
    const model = new Group();
    const { map } = shop.metal('#9a9ca3');
    const head = shop.unique(
      new MeshStandardMaterial({ color: '#8d9099', map, metalness: 0.6, roughness: 0.45 }),
    );
    const face = () => shop.shape('face', () => new RoundedBoxGeometry(0.84, 0.84, 0.26, 3, 0.07));
    model.add(
      mesh(
        shop.shape('head', () => new RoundedBoxGeometry(0.72, 0.72, 0.62, 3, 0.09)),
        head,
      ),
      mesh(face(), head, [0, 0, 0.42]),
      mesh(face(), head, [0, 0, -0.42]),
      mesh(
        shop.shape('haft', () => new CylinderGeometry(0.1, 0.12, 1.5, 12)),
        shop.stuff('timber', 0),
        [0, -1, 0],
      ),
      mesh(
        shop.shape('knob', () => new SphereGeometry(0.16, 14, 10)),
        shop.metal(BRONZE),
        [0, -1.78, 0],
      ),
      mesh(
        shop.shape('collar', () => new CylinderGeometry(0.17, 0.17, 0.14, 14)),
        shop.metal(BRONZE),
        [0, -0.42, 0],
      ),
    );
    return { model: shaded(model), head };
  }

  private hammer(): Arm {
    const { model, head } = this.maul();
    return {
      model,
      dress: (charge) => {
        heatGlow(head, charge);
        model.position.y = 0.42 + Math.min(1, charge * 5) * 0.55;
        model.rotation.x = -Math.PI / 2 + 0.18 + Math.min(1, charge * 5) * 0.9;
      },
      spray: (effects, at, charge) => {
        if (random() > charge * 0.8) return;
        effects.scatter(at, '#ffb03a', { count: 1, speed: 2.4, size: 0.12, weight: -0.1 });
      },
    };
  }

  /** A thundercloud, with the bolt in the middle of it. */
  private bolt(): Arm {
    const { shop } = this;
    const model = new Group();
    const vapor = shop.unique(
      new MeshStandardMaterial({
        color: '#6d7394',
        roughness: 1,
        emissive: '#8fa8ff',
        emissiveIntensity: 0,
      }),
    );
    for (const [x, y, z, size] of [
      [0, 0, 0, 0.75],
      [-0.75, -0.08, 0.1, 0.6],
      [0.75, -0.05, 0.05, 0.62],
      [-1.35, -0.2, 0, 0.42],
      [1.4, -0.2, 0.1, 0.4],
      [-0.4, 0.3, -0.25, 0.55],
      [0.42, 0.34, -0.2, 0.5],
      [0, -0.1, 0.5, 0.52],
      [0.55, -0.15, -0.5, 0.5],
      [-0.6, -0.2, -0.45, 0.48],
    ] as const) {
      const puff = mesh(
        shop.shape('puff', () => new SphereGeometry(1, 20, 14)),
        vapor,
        [x, y, z],
      );
      puff.scale.set(size, size * 0.78, size);
      model.add(puff);
    }
    const bolt = mesh(
      shop.shape('bolt', () =>
        new ExtrudeGeometry(outlineOf(BOLT), {
          depth: 0.14,
          bevelSize: 0.03,
          bevelThickness: 0.03,
        }).translate(0, 0, -0.07),
      ),
      shop.unique(new MeshBasicMaterial({ color: '#ffe27a' })),
      [0, 0.85, 0.35],
    );
    model.add(bolt, this.halo('#9fb4ff', 3.2));
    return {
      model: shaded(model, false),
      dress: (charge) => {
        vapor.emissiveIntensity = charge * 0.55;
        vapor.color.set('#6d7394').multiplyScalar(1 - charge * 0.35);
        bolt.scale.setScalar(0.85 + charge * 0.4);
      },
      spray: (effects, at, charge) => {
        if (random() > 0.08 + charge * 0.4) return;
        const start = near(at, 0.7);
        effects.zap(start, near(start, 0.7), charge > 0.7 ? '#fff3b0' : '#a9bcff');
      },
    };
  }

  private arrow(): Object3D {
    const { shop } = this;
    const made = new Group();
    const light = shop.material('sun', () => new MeshBasicMaterial({ color: '#ffe27a' }));
    made.add(
      mesh(
        shop.shape('shaft', () => new CylinderGeometry(0.05, 0.05, 1.5, 8).rotateX(Math.PI / 2)),
        light,
        [0, 0, -0.5],
      ),
      mesh(
        shop.shape('tip', () => new ConeGeometry(0.17, 0.5, 8).rotateX(Math.PI / 2)),
        light,
        [0, 0, 0.35],
      ),
    );
    for (const turn of [0, 1, 2]) {
      const vane = mesh(
        shop.shape('vane', () => new BoxGeometry(0.02, 0.2, 0.4).translate(0, 0.12, 0)),
        shop.material('vane', () => new MeshBasicMaterial({ color: '#fff6df' })),
        [0, 0, -1.1],
      );
      vane.rotation.z = (turn * Math.PI * 2) / 3;
      made.add(vane);
    }
    return made;
  }

  /** A bow and a harp in one, with strings between its horns and three arrows on the longest. */
  private arrows(): Arm {
    const { shop } = this;
    const model = new Group();
    const gold = shop.metal('#f0b93a');
    const limb = shop.shape(
      'limb',
      () =>
        new TubeGeometry(
          new CatmullRomCurve3([
            new Vector3(0, 0, -0.62),
            new Vector3(0.45, 0.03, -0.72),
            new Vector3(1.05, 0.06, -0.45),
            new Vector3(1.5, 0.08, 0.1),
            new Vector3(1.78, 0.1, 0),
          ]),
          36,
          0.075,
          10,
        ),
    );
    const horn = shop.shape(
      'horn',
      () =>
        new TubeGeometry(
          new CatmullRomCurve3([
            new Vector3(0.1, 0, 0),
            new Vector3(0.42, 0.2, 0),
            new Vector3(0.34, 0.62, 0),
            new Vector3(0.52, 0.95, 0),
          ]),
          24,
          0.05,
          8,
        ),
    );
    for (const side of [1, -1]) {
      for (const [shape, z] of [
        [limb, 0],
        [horn, -0.66],
      ] as const) {
        const made = mesh(shape, gold, [0, 0, z]);
        // Turned around instead of mirrored, which would turn its faces inside out.
        if (side < 0) made.scale.x = -1;
        model.add(made);
      }
    }
    model.add(
      mesh(
        shop.shape('yoke', () => new CylinderGeometry(0.04, 0.04, 1.05, 8).rotateZ(Math.PI / 2)),
        gold,
        [0, 0.86, -0.66],
      ),
      mesh(
        shop.shape('disc', () => new CylinderGeometry(0.26, 0.26, 0.1, 24).rotateX(Math.PI / 2)),
        shop.material('sun', () => new MeshBasicMaterial({ color: '#ffe27a' })),
        [0, 0.02, -0.66],
      ),
    );
    const silk = shop.material('silk', () => new MeshBasicMaterial({ color: '#fff6df' }));
    const cord = shop.shape('cord', () => new CylinderGeometry(0.014, 0.014, 1, 5));
    for (const x of [-0.2, -0.07, 0.07, 0.2]) {
      const string = mesh(cord, silk, [x, 0.5, -0.66]);
      string.scale.y = 0.72;
      model.add(string);
    }
    const strings = [-1, 1].map(() => {
      const string = mesh(
        shop.shape('pull', () => new CylinderGeometry(0.02, 0.02, 1, 6).rotateX(Math.PI / 2)),
        silk,
      );
      model.add(string);
      return string;
    });
    const nocked = [-0.2, 0, 0.2].map((turn) => {
      const arrow = this.arrow();
      const holder = new Group();
      arrow.position.z = 1.05;
      holder.rotation.y = Math.PI + turn;
      holder.add(arrow);
      model.add(holder);
      return holder;
    });
    const halo = this.halo('#ffd45a', 1);
    model.add(halo);
    return {
      model: shaded(model, false),
      dress: (charge) => {
        const back = 0.12 + charge * 0.95;
        const nock = new Vector3(0, 0.08, back);
        strings.forEach((string, i) => {
          const tip = new Vector3(i ? 1.76 : -1.76, 0.1, 0);
          string.position.copy(tip).lerp(nock, 0.5);
          string.scale.z = tip.distanceTo(nock);
          string.lookAt(model.localToWorld(nock.clone()));
        });
        for (const each of nocked) each.position.copy(nock).setY(0.12);
        halo.position.set(0, 0.1, -1.2 + back);
        halo.scale.setScalar(0.01 + charge * 2.4);
      },
      spray: (effects, at, charge) => {
        if (random() < charge * 0.5) effects.gather(at, 1.5, '#ffd45a', 1, 0.45);
      },
    };
  }

  private fullMoon(radius: number): { body: Group; spin: (time: number, speed: number) => void } {
    const { shop } = this;
    const light = shop.material('moon', () => {
      const map = moonMap();
      const made = new MeshStandardMaterial({
        color: '#aab6ee',
        map,
        roughness: 0.9,
        emissiveMap: map,
      });
      made.emissiveIntensity = 0.75;
      return made;
    });
    const ball = mesh(
      shop.shape('ball', () => new SphereGeometry(1, 48, 32)),
      light,
    );
    ball.scale.setScalar(radius);
    ball.rotation.z = 0.35;
    const body = new Group();
    const sky = WEATHER.map(({ far, seed, cover, pace, dark, pale }, layer) => {
      const clouds = shop.material(
        `weather${layer}`,
        () =>
          new ShaderMaterial({
            ...CLOUD_SHADER,
            transparent: true,
            depthWrite: false,
            uniforms: {
              turn: { value: 0 },
              seed: { value: seed },
              cover: { value: cover },
              dark: { value: new Color(dark) },
              pale: { value: new Color(pale) },
            },
          }),
      );
      const shell = mesh(ball.geometry, clouds);
      shell.scale.setScalar(radius * far);
      shell.rotation.z = 0.35 - layer * 0.5;
      shell.castShadow = shell.receiveShadow = false;
      // After the glow of the moon, or that would shine through the darkest of them.
      shell.renderOrder = layer + 1;
      body.add(shell);
      return { turn: clouds.uniforms.turn, pace };
    });
    body.add(ball, this.halo('#8fa8ff', radius * 4.2));
    /** Turns it, lets its clouds drift, and lets its light go from blue to violet and rose and back. */
    const spin = (time: number, speed: number) => {
      ball.rotation.y = time * speed;
      for (const { turn, pace } of sky) if (turn) turn.value = time * pace;
      light.emissive.setHSL(0.72 - Math.cos(time * 0.6) * 0.12, 0.85, 0.66);
    };
    return { body, spin };
  }

  /** The full moon, with its phases around it. */
  private moon(): Arm {
    const { shop } = this;
    const model = new Group();
    const { body, spin } = this.fullMoon(0.9);
    const silver = shop.metal('#dfe6ff');
    const ring = new Group();
    ring.rotation.x = 0.42;
    const orbit = new Group();
    ring.add(orbit);
    orbit.add(
      mesh(
        shop.shape('orbit', () => new TorusGeometry(1.42, 0.018, 8, 80).rotateX(Math.PI / 2)),
        silver,
      ),
    );
    // Each is half dark, turned so that they go from new to full and back.
    const lit = shop.material('phase', () => new MeshBasicMaterial({ color: '#f2f5ff' }));
    const dark = shop.material('phaseDark', () => new MeshBasicMaterial({ color: '#39457c' }));
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const phase = new Group();
      const half = (start: number) =>
        shop.shape(`half${start}`, () => new SphereGeometry(0.11, 16, 12, start, Math.PI));
      phase.add(mesh(half(0), lit), mesh(half(Math.PI), dark));
      phase.position.set(Math.cos(angle) * 1.42, 0, Math.sin(angle) * 1.42);
      phase.rotation.y = angle * 2;
      orbit.add(phase);
    }
    model.add(body, ring);
    model.position.y = 0.9;
    return {
      model,
      dress: (charge, time) => {
        spin(time, 0.55);
        orbit.rotation.y = -time * 0.3;
        body.scale.setScalar(1 + charge * 0.25);
      },
      spray: (effects, at, charge) => {
        if (random() > 0.25 + charge * 0.5) return;
        const color = random() < 0.4 ? '#f0c8ff' : '#a9bcff';
        effects.scatter(near(at, 0.9), color, { count: 1, speed: 0.7, size: 0.3, weight: -0.02 });
      },
    };
  }

  /** A shaft with points at the end of it, all along -z. */
  private fork(points: readonly number[], metal: MeshStandardMaterial): Group {
    const { shop } = this;
    const made = new Group();
    made.add(
      mesh(
        shop.shape('staff', () => new CylinderGeometry(0.06, 0.075, 2.6, 12).rotateX(Math.PI / 2)),
        metal,
        [0, 0, 0.5],
      ),
      mesh(
        shop.shape('cuff', () => new SphereGeometry(0.13, 14, 10)),
        metal,
        [0, 0, -0.8],
      ),
    );
    for (const x of points) {
      if (x) {
        made.add(
          mesh(
            shop.shape(
              `tine${x}`,
              () =>
                new TubeGeometry(
                  new CatmullRomCurve3([
                    new Vector3(0, 0, -0.8),
                    new Vector3(x * 0.75, 0, -0.9),
                    new Vector3(x, 0, -1.25),
                    new Vector3(x * 0.92, 0, -1.8),
                  ]),
                  24,
                  0.06,
                  8,
                ),
            ),
            metal,
          ),
        );
      }
      const long = x ? 0 : 0.25;
      if (!x) {
        made.add(
          mesh(
            shop.shape('midTine', () =>
              new CylinderGeometry(0.06, 0.06, 1.2, 8).rotateX(Math.PI / 2),
            ),
            metal,
            [0, 0, -1.4],
          ),
        );
      }
      const barb = mesh(
        shop.shape('barb', () => new ConeGeometry(0.17, 0.5, 4).rotateX(-Math.PI / 2)),
        metal,
        [x * 0.92, 0, -1.95 - long],
      );
      barb.scale.y = 0.5;
      made.add(barb);
    }
    return made;
  }

  /** The trident, pointed where it will shake, with the sea running around it. */
  private quake(): Arm {
    const { shop } = this;
    const model = new Group();
    model.add(this.fork([-0.5, 0, 0.5], shop.metal('#57b9d8')));
    const sea = shop.material(
      'sea',
      () =>
        new MeshStandardMaterial({
          color: '#3fa9e0',
          transparent: true,
          opacity: 0.72,
          roughness: 0.08,
          metalness: 0.1,
          emissive: '#1466a8',
          emissiveIntensity: 0.55,
        }),
    );
    const swirl = new Group();
    for (const [i, thick] of [0.1, 0.07, 0.05].entries()) {
      const stream = mesh(
        shop.shape(`stream${i}`, () => {
          const points = Array.from({ length: 40 }, (_, step) => {
            const along = step / 39;
            const angle = along * Math.PI * 5;
            const wide = 0.24 + Math.sin(along * Math.PI) * (0.26 + i * 0.09);
            return new Vector3(Math.cos(angle) * wide, Math.sin(angle) * wide, 1.5 - along * 3);
          });
          return new TubeGeometry(new CatmullRomCurve3(points), 160, thick, 8);
        }),
        sea,
      );
      stream.rotation.z = (i * Math.PI * 2) / 3;
      swirl.add(stream);
    }
    model.add(swirl);
    model.rotation.x = 0.5;
    model.position.y = 0.3;
    return {
      model: shaded(model, false),
      dress: (charge, time) => {
        swirl.rotation.z = -time * 1.6;
        swirl.scale.set(0.85 + charge * 0.75, 0.85 + charge * 0.75, 1);
      },
      spray: (effects, at, charge) => {
        if (random() > charge) return;
        effects.scatter(near(at, 0.6), '#7fd4ff', { count: 2, speed: 2.4, size: 0.2, weight: 0.4 });
      },
    };
  }

  /** The two-pointed staff of the underworld, with the dark gathering between its points. */
  private abyss(): Arm {
    const { shop } = this;
    const model = new Group();
    model.add(this.fork([-0.46, 0.46], shop.metal('#6a5a8c')));
    const orb = mesh(
      shop.shape('orb', () => new SphereGeometry(1, 28, 20)),
      shop.material('orb', () => new MeshBasicMaterial({ color: '#0a0413' })),
      [0, 0, -1.75],
    );
    const rings = [0.5, 1.4, 2.4].map((tilt, i) => {
      const ring = mesh(
        shop.shape('shade', () => new TorusGeometry(1, 0.045, 8, 48)),
        shop.material(
          `shade${i % 2}`,
          () =>
            new MeshBasicMaterial({
              color: i % 2 ? '#6ff0a8' : '#a06bff',
              transparent: true,
              opacity: 0.85,
            }),
        ),
        [0, 0, -1.75],
      );
      ring.rotation.set(tilt, tilt * 1.7, 0);
      model.add(ring);
      return ring;
    });
    const halo = this.halo('#8a4dff', 1);
    halo.position.z = -1.75;
    model.add(orb, halo);
    // Lower than the trident, so that the orb stays clear of the mark.
    model.rotation.x = 0.12;
    model.position.y = -0.1;
    return {
      model: shaded(model, false),
      dress: (charge, time) => {
        const size = 0.16 + charge * 0.36;
        orb.scale.setScalar(size);
        halo.scale.setScalar(size * 5);
        rings.forEach((ring, i) => {
          ring.scale.setScalar(size * (1.35 + i * 0.22));
          ring.rotation.z = time * (1.2 + i * 0.5);
          ring.rotation.y = i * 1.7 + time * 0.8;
        });
      },
      spray: (effects, at, charge) => {
        if (random() < 0.3 + charge * 0.6) {
          effects.gather(at, 1.3 + charge, random() < 0.3 ? '#6ff0a8' : '#a06bff', 1, 0.6);
        }
      },
    };
  }

  private lance(): Group {
    const { shop } = this;
    const made = new Group();
    const blade = mesh(
      shop.shape('blade', () =>
        new ExtrudeGeometry(
          outlineOf(
            both([
              [0, 1.05],
              [0.1, 0.72],
              [0.19, 0.36],
              [0.15, 0.14],
              [0.06, 0],
            ]),
          ),
          { depth: 0.03, bevelSize: 0.02, bevelThickness: 0.05, bevelSegments: 2 },
        )
          .translate(0, 0, -0.015)
          .rotateX(Math.PI / 2),
      ),
      shop.metal('#f3e2b0'),
      [0, 0, 0.7],
    );
    made.add(
      blade,
      mesh(
        shop.shape('pike', () => new CylinderGeometry(0.05, 0.05, 2.9, 10).rotateX(Math.PI / 2)),
        shop.stuff('timber', 1),
        [0, 0, -0.7],
      ),
      mesh(
        shop.shape('butt', () => new ConeGeometry(0.08, 0.4, 10).rotateX(-Math.PI / 2)),
        shop.metal(BRONZE),
        [0, 0, -2.3],
      ),
    );
    return made;
  }

  /** Her spear, laid over the shield with the gorgon on it. */
  private spear(): Arm {
    const { shop } = this;
    const model = new Group();
    const spear = this.lance();
    spear.rotation.y = Math.PI;
    const shield = new Group();
    shield.add(
      mesh(
        shop.shape(
          'shield',
          () =>
            new LatheGeometry(
              [
                [0, 0.2],
                [0.5, 0.17],
                [0.86, 0.06],
                [1.05, 0],
                [1.08, -0.05],
                [0.9, -0.03],
                [0, 0.1],
              ].map(([x, y]) => new Vector2(x, y)),
              44,
            ),
        ),
        shop.material(
          'shield',
          () =>
            new MeshStandardMaterial({
              color: '#d19a45',
              metalness: 0.7,
              roughness: 0.3,
              side: DoubleSide,
            }),
        ),
      ),
      mesh(
        shop.shape('boss', () => new CylinderGeometry(0.42, 0.42, 0.04, 32)),
        shop.material('boss', () => new MeshStandardMaterial({ map: this.face, roughness: 0.6 })),
        [0, 0.2, 0],
      ),
    );
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      shield.add(
        mesh(
          shop.shape('stud', () => new SphereGeometry(0.05, 10, 8)),
          shop.metal('#f3e2b0'),
          [Math.cos(angle) * 0.92, 0.07, Math.sin(angle) * 0.92],
        ),
      );
    }
    shield.rotation.x = 0.3;
    const halo = this.halo('#ffe9ad', 1);
    model.add(shield, spear, halo);
    return {
      model: shaded(model, false),
      dress: (charge) => {
        // Drawn back over the shoulder.
        spear.position.set(0, 0.42 + charge * 0.12, charge * 0.85);
        halo.position.set(0, 0.5, -1.2 + charge * 0.85);
        halo.scale.setScalar(0.01 + charge * 1.7);
      },
      spray: (effects, at, charge) => {
        if (random() < charge * 0.4) effects.gather(at, 1.2, '#ffe9ad', 1, 0.4);
      },
    };
  }

  /** One feather of a peacock, standing up from its foot. */
  private feather(): Group {
    const { shop } = this;
    const made = new Group();
    const leaf = (key: string, color: string, wide: number, tall: number, y: number, z: number) =>
      mesh(
        shop.shape(key, () => new SphereGeometry(1, 18, 12).scale(wide, tall, 0.02)),
        shop.material(
          key,
          () =>
            new MeshStandardMaterial({
              color,
              metalness: 0.35,
              roughness: 0.35,
              emissive: color,
              emissiveIntensity: 0.35,
            }),
        ),
        [0, y, z],
      );
    made.add(
      mesh(
        shop.shape('quill', () => new CylinderGeometry(0.012, 0.025, 1.5, 6)),
        shop.metal('#e8d9a0'),
        [0, 0.75, 0],
      ),
      leaf('barbs', '#2f8f6a', 0.21, 0.5, 1.35, 0),
      leaf('eyeRim', '#d9a63a', 0.145, 0.23, 1.5, 0.015),
      leaf('eyeBlue', '#1fa0b8', 0.11, 0.17, 1.49, 0.03),
      leaf('eyeDark', '#2a2f8f', 0.065, 0.1, 1.46, 0.045),
    );
    return made;
  }

  /** Her peacock's tail, which opens as it is charged. */
  private feathers(): Arm {
    const model = new Group();
    const fan = Array.from({ length: 13 }, (_, i) => {
      const feather = this.feather();
      feather.position.z = (i % 2) * 0.05;
      model.add(feather);
      return feather;
    });
    const halo = this.halo('#58d0b4', 1);
    halo.position.y = 1;
    model.add(halo);
    model.position.y = -0.35;
    return {
      model: shaded(model, false),
      dress: (charge) => {
        fan.forEach((feather, i) => {
          const off = i / (fan.length - 1) - 0.5;
          feather.rotation.z = -off * (0.5 + charge * 2.5);
          feather.scale.setScalar(1.05 + charge * 0.3 - Math.abs(off) * 0.35);
        });
        halo.scale.setScalar(0.01 + charge * 4);
      },
      spray: (effects, at, charge) => {
        if (random() > charge * 0.6) return;
        const color = random() < 0.5 ? '#58d0b4' : '#6f8fff';
        effects.scatter(near(at, 1), color, { count: 1, speed: 0.8, size: 0.25, weight: -0.05 });
      },
    };
  }

  /** The hearth that is never let go out. */
  private ember(): Arm {
    const { shop } = this;
    const model = new Group();
    const hearth = shop.brazier([1.7, 1.3, 1.7]);
    const [, flame] = hearth.children;
    const inner = shop.flame(0.5);
    (inner.material as MeshBasicMaterial) = shop.material(
      'innerFlame',
      () => new MeshBasicMaterial({ color: '#fff0b8' }),
    );
    const halo = this.halo('#ff8a2a', 1);
    halo.position.y = 0.9;
    inner.position.set(0, 0.1, 0.32);
    model.add(hearth, inner, halo);
    return {
      model: shaded(model, false),
      dress: (charge, time) => {
        const size = 1.15 + charge * 0.75;
        const breath = 1 + Math.sin(time * 5) * 0.05;
        flame?.scale.set(size, size * breath, size);
        inner.scale.set(size * 0.55, size * 0.6 * breath, size * 0.55);
        halo.scale.setScalar(1.6 + charge * 3);
      },
      spray: (effects, [x, y, z], charge) => {
        if (random() > charge) return;
        const color = random() < 0.5 ? '#ffb03a' : '#ff6a2a';
        effects.scatter([x, y + 0.6, z], color, { count: 1, speed: 1.6, size: 0.3, weight: -0.25 });
      },
    };
  }

  /** A flake of six arms, facing whoever holds it. */
  private flake(): Group {
    const { shop } = this;
    const made = new Group();
    const ice = shop.material(
      'flake',
      () =>
        new MeshStandardMaterial({
          color: '#e2f5ff',
          roughness: 0.1,
          metalness: 0.15,
          emissive: '#66b8ee',
          emissiveIntensity: 0.55,
        }),
    );
    const bar = shop.shape('needle', () => new BoxGeometry(0.075, 1, 0.075).translate(0, 0.5, 0));
    for (let i = 0; i < 6; i++) {
      const arm = new Group();
      arm.rotation.z = (i * Math.PI) / 3;
      arm.add(mesh(bar, ice));
      for (const [y, long] of [
        [0.42, 0.34],
        [0.68, 0.24],
      ] as const) {
        for (const side of [-1, 1]) {
          const twig = mesh(bar, ice, [0, y, 0]);
          twig.scale.y = long;
          twig.rotation.z = side * 1.05;
          arm.add(twig);
        }
      }
      made.add(arm);
    }
    made.add(
      mesh(
        shop.shape('core', () => new IcosahedronGeometry(0.17)),
        ice,
      ),
    );
    return made;
  }

  /** What is left of the harvest once she grieves: ears of wheat in frost, and a flake over them. */
  private winter(): Arm {
    const { shop } = this;
    const model = new Group();
    const straw = shop.metal('#d8c27a');
    const rime = shop.material(
      'rime',
      () => new MeshStandardMaterial({ color: '#dff2ff', roughness: 0.4 }),
    );
    for (let i = 0; i < 7; i++) {
      const ear = new Group();
      ear.add(
        mesh(
          shop.shape('stalk', () => new CylinderGeometry(0.02, 0.025, 1.3, 6)),
          straw,
        ),
      );
      for (let grain = 0; grain < 8; grain++) {
        const side = grain % 2 ? 1 : -1;
        const seed = mesh(
          shop.shape('grain', () => new SphereGeometry(1, 8, 6).scale(0.05, 0.11, 0.05)),
          grain > 4 ? rime : straw,
          [side * 0.055, 0.5 + grain * 0.07, 0],
        );
        seed.rotation.z = -side * 0.45;
        ear.add(seed);
      }
      ear.position.set((i - 3) * 0.07, -0.2, i % 2 ? 0.05 : -0.05);
      ear.rotation.z = -(i - 3) * 0.24;
      model.add(ear);
    }
    model.add(
      mesh(
        shop.shape('band2', () => new TorusGeometry(0.2, 0.05, 8, 24).rotateX(Math.PI / 2)),
        shop.metal('#8fc4e8'),
        [0, -0.3, 0],
      ),
    );
    const flake = this.flake();
    flake.position.set(0, 0.85, 0.35);
    const halo = this.halo('#8fd0ff', 1);
    halo.position.copy(flake.position);
    const cold = mesh(
      shop.shape('cold', () => new RingGeometry(0.97, 1, 64)),
      shop.material('cold', () => new MeshBasicMaterial({ color: '#d4f0ff', side: DoubleSide })),
      [0, 0.85, 0.3],
    );
    model.add(flake, halo, cold);
    return {
      model: shaded(model, false),
      dress: (charge, time) => {
        flake.rotation.z = time * 0.35 + charge * 2;
        flake.scale.setScalar(0.5 + charge * 0.7);
        cold.scale.setScalar(0.01 + charge * 1.4);
        halo.scale.setScalar(1.4 + charge * 3);
      },
      spray: (effects, at, charge) => {
        if (random() > 0.2 + charge * 0.7) return;
        effects.scatter(near(at, 1.2), '#e2f5ff', {
          count: 1,
          speed: 0.9,
          size: 0.2,
          weight: 0.06,
        });
      },
    };
  }

  /** The anvil, with its top at nothing, and the column under it that grows with the view. */
  anvil(): { model: Object3D; column: Object3D } {
    const { shop } = this;
    const iron = shop.material(
      'anvil',
      () =>
        new MeshStandardMaterial({
          color: '#6b6e7c',
          map: shop.metal('#9a9ca3').map,
          metalness: 0.75,
          roughness: 0.42,
          vertexColors: true,
        }),
    );
    // Clear enough to see what stands behind it.
    const clear = <T extends MeshStandardMaterial>(key: string, solid: T) =>
      shop.material(key, () => {
        const made = solid.clone();
        made.transparent = true;
        made.opacity = 0.7;
        return made;
      });
    const stone = clear('clearStone', shop.stuff('marble', 3));
    const model = new Group();
    model.add(
      mesh(shop.shape('anvilBody', anvilBody), iron),
      mesh(shop.shape('anvilFoot', anvilFoot), iron),
      mesh(
        shop.shape('capital', () => new RoundedBoxGeometry(2.4, 0.3, 2.4, 2, 0.06)),
        stone,
        [0, -1.23, 0],
      ),
      mesh(
        shop.shape('ring', () => new TorusGeometry(0.98, 0.12, 10, 32).rotateX(Math.PI / 2)),
        clear('clearRing', shop.metal(BRONZE)),
        [0, -1.45, 0],
      ),
    );
    const column = mesh(
      shop.shape('column', () => drum([1.8, 1, 1.8], true).translate(0, -0.5, 0)),
      stone,
    );
    return { model: shaded(model), column: shaded(column) };
  }

  /** The trident as it comes down on the ground, points first. */
  plunging(): Object3D {
    const trident = this.fork([-0.5, 0, 0.5], this.shop.metal('#57b9d8'));
    trident.rotation.x = -Math.PI / 2;
    const model = new Group();
    model.add(trident);
    model.scale.setScalar(1.8);
    return model;
  }
}
