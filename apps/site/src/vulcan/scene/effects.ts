import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Points,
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
import type { Vec } from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import { gain, spark } from '@/vulcan/scene/textures';

const SHARDS = 420;
const SPARKS = 900;
const GRAVITY = 22;
const PULL = new Vector3(0, -GRAVITY, 0);

interface Shard {
  at: Vector3;
  going: Vector3;
  turn: Vector3;
  size: number;
  age: number;
  life: number;
}

interface Passing {
  object: Object3D;
  age: number;
  life: number;
  /** Changes with how much of its life has gone. */
  grow: (gone: number) => void;
  drop: () => void;
}

const random = Math.random;

/** What comes and goes: splinters, sparks, shock waves, lightning and what was gained. */
export class Effects {
  readonly group = new Group();
  private readonly shards: Shard[] = [];
  private readonly shardMesh: InstancedMesh;
  private nextShard = 0;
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
  private readonly glow: Texture = spark();
  /** How many pixels a meter fills when it is a meter away. */
  private readonly scale = { value: 600 };
  private passing: Passing[] = [];
  private readonly dummy = new Object3D();
  /** With reduced motion there is less of everything, and none of it flies far. */
  private readonly calm: boolean;

  constructor(calm: boolean) {
    this.calm = calm;
    this.shardMesh = new InstancedMesh(
      new BoxGeometry(1, 0.55, 0.4),
      new MeshStandardMaterial({ roughness: 0.8 }),
      SHARDS,
    );
    this.shardMesh.castShadow = true;
    this.shardMesh.frustumCulled = false;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < SHARDS; i++) {
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
      this.shardMesh.setColorAt(i, new Color('#fff'));
      this.shards.push({
        at: new Vector3(),
        going: new Vector3(),
        turn: new Vector3(),
        size: 0,
        age: 1,
        life: 1,
      });
    }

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
    this.group.add(this.shardMesh, this.sparks);
  }

  resize(height: number): void {
    this.scale.value = height;
  }

  dispose(): void {
    for (const each of this.passing) each.drop();
    this.shardMesh.geometry.dispose();
    (this.shardMesh.material as MeshStandardMaterial).dispose();
    this.shardMesh.dispose();
    this.sparks.geometry.dispose();
    this.sparks.material.dispose();
    this.glow.dispose();
  }

  /** Splinters of something that broke, thrown out from all of where it was. */
  shatter([x, y, z]: Vec, size: Vec, color: string, speed = 5): void {
    const tint = new Color(color);
    const count = this.calm ? 8 : 22;
    for (let i = 0; i < count; i++) {
      const index = this.nextShard;
      this.nextShard = (index + 1) % SHARDS;
      const shard = nth(this.shards, index);
      const off = size.map((each) => between(random, -each / 2, each / 2)) as [
        number,
        number,
        number,
      ];
      shard.at.set(x + off[0], y + off[1], z + off[2]);
      shard.going
        .set(between(random, -1, 1), between(random, 0, 1.3), between(random, -1, 1))
        .multiplyScalar(speed);
      shard.turn.set(between(random, -9, 9), between(random, -9, 9), between(random, -9, 9));
      shard.size =
        between(random, 0.12, 0.34) * Math.min(1.2, Math.cbrt(size[0] * size[1] * size[2]));
      shard.age = 0;
      shard.life = between(random, 0.9, 1.8);
      this.shardMesh.setColorAt(index, tint.clone().multiplyScalar(between(random, 0.7, 1.05)));
    }
    if (this.shardMesh.instanceColor) this.shardMesh.instanceColor.needsUpdate = true;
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

  private pass(object: Object3D, life: number, grow: Passing['grow'], drop: Passing['drop']): void {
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

  /** Words that rise from a place and fade. */
  tell([x, y, z]: Vec, text: string, color: string): void {
    const map = gain(text, color);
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
    this.shards.forEach((shard, index) => {
      if (shard.age >= shard.life) return;
      shard.age += seconds;
      shard.going.addScaledVector(PULL, seconds);
      shard.at.addScaledVector(shard.going, seconds);
      if (shard.at.y < 0.06) {
        shard.at.y = 0.06;
        shard.going.set(shard.going.x * 0.5, Math.abs(shard.going.y) * 0.25, shard.going.z * 0.5);
        shard.turn.multiplyScalar(0.5);
      }
      const left = Math.max(0, 1 - shard.age / shard.life);
      this.dummy.position.copy(shard.at);
      this.dummy.rotation.set(
        shard.turn.x * shard.age,
        shard.turn.y * shard.age,
        shard.turn.z * shard.age,
      );
      this.dummy.scale.setScalar(shard.size * Math.min(1, left * 3));
      this.dummy.updateMatrix();
      this.shardMesh.setMatrixAt(index, this.dummy.matrix);
    });
    this.shardMesh.instanceMatrix.needsUpdate = true;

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
