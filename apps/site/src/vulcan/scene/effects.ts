import type { Object3D } from 'three';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  CylinderGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
  type Texture,
} from 'three';
import { between } from '@colosseum/core/random';
import type { Pose } from '@/vulcan/engine/arena';
import type { Block, Vec } from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import { profileOf } from '@/vulcan/engine/shapes';
import { GRAVITY } from '@/vulcan/engine/weapons';
import { coinsFor, snake, Swarm } from '@/vulcan/scene/debris';
import { gain, spark } from '@/vulcan/scene/textures';

const SPARKS = 1400;
const COIN = new Color('#ffc83d');
const SNAKE = new Color('#7fc25a');
const STONE = new Color('#9a968f');

type Triple = [number, number, number];

interface Passing {
  object: Object3D;
  age: number;
  life: number;
  /** Changes with how much of its life has gone. */
  grow: (gone: number) => void;
  drop: () => void;
}

const random = Math.random;

const scatterWay = (speed: number, up = 1.3): Triple => [
  between(random, -1, 1) * speed,
  between(random, 0, up) * speed,
  between(random, -1, 1) * speed,
];

/** What comes and goes: splinters, sparks, shock waves, lightning and what was gained. */
export class Effects {
  readonly group = new Group();
  private readonly shards: Swarm;
  private readonly coins: Swarm;
  private readonly snakes: Swarm;
  private readonly sparkAt = new Float32Array(SPARKS * 3);
  private readonly sparkColor = new Float32Array(SPARKS * 3);
  private readonly sparkLook = new Float32Array(SPARKS * 2);
  private readonly sparkGoing = Array.from({ length: SPARKS }, () => new Vector3());
  private readonly sparkLife = Array.from({ length: SPARKS }, () => ({
    age: 1,
    life: 1,
    weight: 0,
  }));
  private nextSpark = 0;
  private readonly sparks: Points<BufferGeometry, ShaderMaterial>;
  readonly glow: Texture = spark();
  /** How many pixels a meter fills when it is a meter away. */
  private readonly scale = { value: 600 };
  private passing: Passing[] = [];
  /** With reduced motion there is less of everything, and none of it flies far. */
  private readonly calm: boolean;

  constructor(calm: boolean) {
    this.calm = calm;
    this.shards = new Swarm(
      new BoxGeometry(1, 1, 1),
      new MeshStandardMaterial({ roughness: 0.85 }),
      1500,
    );
    this.coins = new Swarm(
      new CylinderGeometry(0.5, 0.5, 0.13, 14),
      new MeshStandardMaterial({
        metalness: 0.6,
        roughness: 0.25,
        emissive: '#8a5200',
        emissiveIntensity: 0.5,
      }),
      400,
    );
    this.snakes = new Swarm(snake(), new MeshStandardMaterial({ roughness: 0.6 }), 60);

    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(this.sparkAt, 3));
    shape.setAttribute('tint', new BufferAttribute(this.sparkColor, 3));
    shape.setAttribute('look', new BufferAttribute(this.sparkLook, 2));
    this.sparks = new Points(
      shape,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { glow: { value: this.glow }, scale: this.scale },
        vertexShader: `attribute vec3 tint; attribute vec2 look; uniform float scale;
          varying vec3 vTint; varying float vShown;
          void main() {
            vec4 at = modelViewMatrix * vec4(position, 1.0);
            vTint = tint; vShown = look.y;
            gl_PointSize = look.x * scale / -at.z;
            gl_Position = projectionMatrix * at;
          }`,
        fragmentShader: `uniform sampler2D glow; varying vec3 vTint; varying float vShown;
          void main() {
            float bright = texture2D(glow, gl_PointCoord).a * vShown;
            gl_FragColor = vec4(vTint * bright, bright);
          }`,
      }),
    );
    this.sparks.frustumCulled = false;
    this.group.add(this.shards.mesh, this.coins.mesh, this.snakes.mesh, this.sparks);
  }

  resize(height: number): void {
    this.scale.value = height;
  }

  dispose(): void {
    for (const each of this.passing) each.drop();
    for (const swarm of [this.shards, this.coins, this.snakes]) swarm.dispose();
    this.sparks.geometry.dispose();
    this.sparks.material.dispose();
    this.glow.dispose();
  }

  /** Splinters of something that broke, thrown out from all of where it was. */
  shatter([x, y, z]: Vec, size: Vec, color: string, speed = 5, count = 22): void {
    const tint = new Color(color);
    const large = Math.min(1.2, Math.cbrt(size[0] * size[1] * size[2]));
    for (let i = 0; i < (this.calm ? count / 3 : count); i++) {
      const [dx, dy, dz] = size.map((each) => between(random, -each / 2, each / 2)) as Triple;
      const own = between(random, 0.12, 0.34) * large;
      this.shards.add({
        at: [x + dx, y + dy, z + dz],
        going: scatterWay(speed),
        spin: 9,
        size: [own, own * 0.55, own * 0.4],
        life: between(random, 0.9, 1.8),
        color: tint.clone().multiplyScalar(between(random, 0.7, 1.05)),
      });
    }
  }

  /** What lay on the ground comes apart where it lies, and is gone as dust. */
  crumble({ at, turn }: Pose, { size, shape }: Block, color: string): void {
    const tint = new Color(color);
    const most = this.calm ? 2 : 4;
    const parts = size.map((each) =>
      Math.min(most, Math.max(1, Math.round(each / 0.42))),
    ) as Triple;
    const cell = size.map((each, axis) => each / nth(parts, axis)) as Triple;
    const pose = new Quaternion(...turn);
    const place = new Vector3();
    for (let i = 0; i < parts[0] * parts[1] * parts[2]; i++) {
      const step = [
        i % parts[0],
        Math.floor(i / parts[0]) % parts[1],
        Math.floor(i / parts[0] / parts[1]),
      ];
      const off = step.map(
        (each, axis) => (each + 0.5) * nth(cell, axis) - nth(size, axis) / 2,
      ) as Triple;
      const isRound = shape !== 'box' && !profileOf(shape, size);
      if (isRound && Math.hypot(off[0] / size[0], off[2] / size[2]) > 0.5) continue;
      place.set(...off).applyQuaternion(pose);
      this.shards.add({
        at: [at[0] + place.x, at[1] + place.y, at[2] + place.z],
        going: [between(random, -0.7, 0.7), between(random, -0.2, 0.7), between(random, -0.7, 0.7)],
        spin: 3,
        pose,
        size: cell,
        life: between(random, 0.35, 0.75),
        delay: between(random, 0, 0.28),
        color: tint.clone().multiplyScalar(between(random, 0.75, 1.05)),
      });
    }
    for (let i = 0; i < 4; i++) {
      const spread = Math.max(...size) / 3;
      const [x, z] = [between(random, -spread, spread), between(random, -spread, spread)];
      this.scatter([at[0] + x, 0.25, at[2] + z], '#a8957a', {
        count: 5,
        speed: 1.1,
        size: 1.1,
        life: 1,
        weight: -0.02,
      });
    }
  }

  /** What gold was worth, in coins. */
  pay([x, y, z]: Vec, worth: number): void {
    const count = coinsFor(worth);
    for (let i = 0; i < (this.calm ? count / 3 : count); i++) {
      const own = between(random, 0.2, 0.3);
      this.coins.add({
        at: [x + between(random, -0.3, 0.3), y, z + between(random, -0.3, 0.3)],
        going: scatterWay(4 + Math.min(4, worth * 0.4), 1.9),
        spin: 16,
        size: [own, own, own],
        life: between(random, 1.1, 2),
        delay: this.calm ? 0 : between(random, 0, 0.05),
        bounce: 0.5,
        color: COIN.clone().multiplyScalar(between(random, 0.85, 1.1)),
      });
    }
  }

  /** Her snakes leap out, turn to stone in the air and break up before they land. */
  hiss([x, y, z]: Vec): void {
    for (let i = 0; i < (this.calm ? 4 : 11); i++) {
      const own = between(random, 0.55, 0.85);
      const [out, , side] = scatterWay(4);
      this.snakes.add({
        at: [x, y + 0.3, z],
        going: [out, between(random, 6, 9.5), side],
        spin: 13,
        size: [own, own, own],
        life: between(random, 0.75, 0.95),
        color: SNAKE.clone().multiplyScalar(between(random, 0.75, 1.15)),
        turnsTo: { color: STONE, at: 0.55 },
        onEnd: (at) => this.shatter(at, [0.4, 0.4, 0.4], '#8d8a84', 1.6, 7),
      });
    }
  }

  /** Sparks from one place. `weight` is how much of the pull downward they feel. */
  scatter(
    [x, y, z]: Vec,
    color: string,
    { count = 20, speed = 6, size = 0.25, life = 0.6, weight = 0.5 } = {},
  ): void {
    const tint = new Color(color);
    for (let i = 0; i < (this.calm ? count / 3 : count); i++) {
      const index = this.nextSpark;
      this.nextSpark = (index + 1) % SPARKS;
      this.sparkAt.set([x, y, z], index * 3);
      this.sparkColor.set([tint.r, tint.g, tint.b], index * 3);
      this.sparkLook[index * 2] = size * between(random, 0.5, 1.3);
      nth(this.sparkGoing, index)
        .set(between(random, -1, 1), between(random, -0.6, 1), between(random, -1, 1))
        .normalize()
        .multiplyScalar(speed * between(random, 0.3, 1));
      this.sparkLife[index] = { age: 0, life: life * between(random, 0.6, 1.3), weight };
    }
    for (const name of ['tint', 'look']) this.sparks.geometry.getAttribute(name).needsUpdate = true;
  }

  /** Sparks that fall in toward a place from all around it. */
  gather([x, y, z]: Vec, radius: number, color: string, count = 4, life = 0.5): void {
    if (this.calm) return;
    for (let i = 0; i < count; i++) {
      const way = new Vector3(
        between(random, -1, 1),
        between(random, -1, 1),
        between(random, -1, 1),
      );
      way.normalize().multiplyScalar(radius);
      const start: Vec = [x + way.x, y + way.y, z + way.z];
      const index = this.nextSpark;
      this.scatter(start, color, { count: 1, size: 0.4, life, weight: 0 });
      // They slow down on the way, so they set off faster than the distance asks for.
      nth(this.sparkGoing, index)
        .copy(way)
        .multiplyScalar(-1.7 / life);
    }
  }

  /** Something solid that is shown for a while, and changes as it goes. */
  pass(object: Object3D, life: number, grow: Passing['grow'], drop: Passing['drop']): void {
    this.group.add(object);
    grow(0);
    this.passing.push({ object, age: 0, life, grow, drop });
  }

  /** A ball of light that swells and fades. */
  swell([x, y, z]: Vec, radius: number, color: string, life = 0.45): void {
    const material = new SpriteMaterial({
      map: this.glow,
      color,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const ball = new Sprite(material);
    ball.position.set(x, y, z);
    this.pass(
      ball,
      life,
      (gone) => {
        ball.scale.setScalar(radius * 2.2 * (0.25 + 0.75 * (1 - (1 - gone) ** 3)));
        material.opacity = 0.9 * (1 - gone) ** 1.4;
      },
      () => material.dispose(),
    );
  }

  /** A ring that runs outward along the ground or a wall. */
  ripple([x, y, z]: Vec, radius: number, color: string, life = 0.9): void {
    const material = new MeshBasicMaterial({ color, transparent: true, depthWrite: false });
    const ring = new Mesh(new RingGeometry(0.9, 1, 56).rotateX(-Math.PI / 2), material);
    ring.position.set(x, y + 0.05, z);
    this.pass(
      ring,
      life,
      (gone) => {
        ring.scale.setScalar(0.2 + radius * (1 - (1 - gone) ** 2));
        material.opacity = 0.7 * (1 - gone);
      },
      () => {
        ring.geometry.dispose();
        material.dispose();
      },
    );
  }

  lightning([x, y, z]: Vec): void {
    const points = Array.from({ length: 12 }, (_, i) => {
      const sway = i === 0 ? 0 : 0.5 + i * 0.09;
      return new Vector3(
        x + between(random, -sway, sway),
        y + i * 3.2,
        z + between(random, -sway, sway),
      );
    });
    const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0);
    const material = new MeshBasicMaterial({ color: '#fff3b0', transparent: true });
    const bolt = new Mesh(new TubeGeometry(curve, 66, 0.14, 6), material);
    this.pass(
      bolt,
      0.6,
      (gone) => {
        material.opacity = 1 - gone ** 2;
      },
      () => {
        bolt.geometry.dispose();
        material.dispose();
      },
    );
  }

  /** A short arc between two places. */
  zap(start: Vec, end: Vec, color: string): void {
    const points = Array.from({ length: 6 }, (_, i) => {
      const sway = i % 5 ? 0.16 : 0;
      return new Vector3(
        ...(start.map(
          (from, axis) => from + (nth(end, axis) - from) * (i / 5) + between(random, -sway, sway),
        ) as Triple),
      );
    });
    const material = new MeshBasicMaterial({ color, transparent: true });
    const arc = new Mesh(
      new TubeGeometry(new CatmullRomCurve3(points, false, 'catmullrom', 0), 15, 0.022, 4),
      material,
    );
    this.pass(
      arc,
      0.16,
      (gone) => {
        material.opacity = 1 - gone;
      },
      () => {
        arc.geometry.dispose();
        material.dispose();
      },
    );
  }

  /** Words that rise from a place and fade. */
  tell([x, y, z]: Vec, text: string, color: string, isThrow = false): void {
    const map = gain(text, color, isThrow);
    const material = new SpriteMaterial({ map, transparent: true, depthTest: false });
    const label = new Sprite(material);
    label.scale.setScalar(2.6);
    this.pass(
      label,
      1.5,
      (gone) => {
        label.position.set(x, y + 0.6 + (this.calm ? 0.5 : gone * 2.2), z);
        material.opacity = Math.min(1, gone * 8, (1 - gone) * 2.5);
      },
      () => {
        map.dispose();
        material.dispose();
      },
    );
  }

  advance(seconds: number): void {
    for (const swarm of [this.shards, this.coins, this.snakes]) swarm.advance(seconds);

    for (let i = 0; i < SPARKS; i++) {
      const each = nth(this.sparkLife, i);
      if (each.age >= each.life) continue;
      each.age += seconds;
      const going = nth(this.sparkGoing, i);
      going.multiplyScalar(1 - Math.min(0.9, seconds * 2.2));
      going.y -= GRAVITY * each.weight * seconds;
      [going.x, going.y, going.z].forEach((way, axis) => {
        this.sparkAt[i * 3 + axis] = nth(this.sparkAt, i * 3 + axis) + way * seconds;
      });
      this.sparkLook[i * 2 + 1] = Math.max(0, 1 - each.age / each.life);
    }
    this.sparks.geometry.getAttribute('position').needsUpdate = true;
    this.sparks.geometry.getAttribute('look').needsUpdate = true;

    this.passing = this.passing.filter((each) => {
      each.age += seconds;
      each.grow(Math.min(1, each.age / each.life));
      if (each.age < each.life) return true;
      this.group.remove(each.object);
      each.drop();
      return false;
    });
  }
}
