import {
  CatmullRomCurve3,
  Color,
  InstancedMesh,
  Object3D,
  Quaternion,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { between } from '@colosseum/core/random';
import type { Vec } from '@/vulcan/engine/blocks';
import { GRAVITY } from '@/vulcan/engine/weapons';

/** Seven for each that gold is worth, but fewer and fewer more, so that no pile is ever too large. */
export const coinsFor = (worth: number) => Math.round((7 * worth) / (1 + (worth - 1) / 11));

/** One small thing that flies, falls and is gone. */
interface Bit {
  at: Vec;
  going: Vec;
  /** The most it turns in a second, in radians. */
  spin: number;
  /** How it is turned to begin with. */
  pose?: Quaternion;
  size: Vec;
  life: number;
  /** Seconds it holds still before it goes anywhere. */
  delay?: number;
  /** How much of its speed the ground gives back. */
  bounce?: number;
  color: Color;
  /** Another color it has from some share of its life on, when it also stops turning. */
  turnsTo?: { color: Color; at: number };
  onEnd?: (at: Vec) => void;
}

interface Flying extends Omit<Bit, 'at' | 'going' | 'spin'> {
  at: Vector3;
  going: Vector3;
  axis: Vector3;
  angle: number;
  spin: number;
  age: number;
  turned: boolean;
}

const random = Math.random;

/** A small snake along z, bent so that turning around itself looks like writhing. */
export function snake(): BufferGeometry {
  const points = Array.from(
    { length: 9 },
    (_, i) => new Vector3(Math.sin(i * 1.15) * 0.13, Math.cos(i * 1.15) * 0.05, i / 8 - 0.5),
  );
  const shape = new TubeGeometry(new CatmullRomCurve3(points), 28, 0.075, 7);
  const at = shape.getAttribute('position');
  // Thin at the tail and thick at the head.
  for (let i = 0; i < at.count; i++) {
    const along = Math.floor(i / 8) / 28;
    const middle = new CatmullRomCurve3(points).getPointAt(along);
    const thick = along > 0.86 ? 1.5 - (along - 0.86) * 6 : 0.25 + along * 0.8;
    at.setXYZ(
      i,
      middle.x + (at.getX(i) - middle.x) * thick,
      middle.y + (at.getY(i) - middle.y) * thick,
      middle.z + (at.getZ(i) - middle.z) * thick,
    );
  }
  shape.computeVertexNormals();
  return shape;
}

/** Many small things of one shape. When there is no room for another, the oldest makes way. */
export class Swarm {
  readonly mesh: InstancedMesh;
  private readonly bits: (Flying | null)[];
  private next = 0;
  private readonly dummy = new Object3D();
  private readonly spare = new Quaternion();

  constructor(shape: BufferGeometry, material: Material, most: number) {
    this.mesh = new InstancedMesh(shape, material, most);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.bits = Array<null>(most).fill(null);
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < most; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, new Color());
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as Material).dispose();
    this.mesh.dispose();
  }

  add({ at, going, spin, ...bit }: Bit): void {
    const index = this.next;
    this.next = (index + 1) % this.bits.length;
    const axis = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    this.bits[index] = {
      ...bit,
      at: new Vector3(...at),
      going: new Vector3(...going),
      axis,
      angle: 0,
      spin: between(random, -spin, spin),
      age: -(bit.delay ?? 0),
      turned: false,
    };
    this.paint(index, bit.color);
  }

  private paint(index: number, color: Color): void {
    this.mesh.setColorAt(index, color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  advance(seconds: number): void {
    const { dummy } = this;
    if (!this.bits.some(Boolean)) return;
    this.bits.forEach((bit, index) => {
      if (!bit) return;
      bit.age += seconds;
      if (bit.age > 0) this.fly(bit, seconds);
      const gone = Math.max(0, bit.age / bit.life);
      if (bit.turnsTo && !bit.turned && gone > bit.turnsTo.at) {
        bit.turned = true;
        this.paint(index, bit.turnsTo.color);
      }
      dummy.position.copy(bit.at);
      dummy.quaternion.setFromAxisAngle(bit.axis, bit.angle);
      if (bit.pose) dummy.quaternion.multiply(this.spare.copy(bit.pose));
      const left = bit.onEnd ? 1 : Math.min(1, Math.max(0, 1 - gone) * 3);
      dummy.scale.set(...bit.size).multiplyScalar(gone >= 1 ? 0 : left);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(index, dummy.matrix);
      if (gone < 1) return;
      this.bits[index] = null;
      bit.onEnd?.([bit.at.x, bit.at.y, bit.at.z]);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private fly(bit: Flying, seconds: number): void {
    bit.going.y -= GRAVITY * seconds;
    bit.at.addScaledVector(bit.going, seconds);
    if (!bit.turned) bit.angle += bit.spin * seconds;
    const low = Math.min(...bit.size) / 2;
    if (bit.at.y > low) return;
    bit.at.y = low;
    bit.going.set(
      bit.going.x * 0.55,
      Math.abs(bit.going.y) * (bit.bounce ?? 0.25),
      bit.going.z * 0.55,
    );
    bit.spin *= 0.6;
  }
}

/** The colors that what breaks leaves behind. */
export const DEBRIS_COLORS = {
  timber: '#b98550',
  marble: '#e6e0d3',
  iron: '#7d8290',
  concrete: '#9d998f',
  bronze: '#c58a42',
  keystone: '#8e3b46',
  fire: '#a8401f',
  gold: '#ffcf5a',
  laurel: '#7a3d9c',
  gorgon: '#7fa36a',
  mist: '#cfeaf5',
  eagle: '#d9a24a',
  hearth: '#d9a24a',
  adamant: '#4c4a63',
} as const;
