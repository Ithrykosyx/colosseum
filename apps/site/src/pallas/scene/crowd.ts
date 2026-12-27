import {
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  TetrahedronGeometry,
  Vector3,
  type ColorRepresentation,
  type Material,
} from 'three';
import { TROOPS, type Troop } from '@/pallas/scene/pieces';

/** The most of each that can be seen at once. */
const MOST: Record<Troop, number> = {
  hoplite: 700,
  rider: 40,
  ship: 16,
  standard: 120,
  arrow: 160,
  boulder: 40,
  citizen: 200,
  sheep: 260,
  pig: 60,
  cow: 60,
  trench: 80,
  wave: 6,
  fin: 1,
};
const SPARKS = 500;
const WHITE = new Color('#ffffff');

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Which way it faces: 0 is toward +z. */
  yaw?: number;
  /** Leaning forward, or lying down. */
  pitch?: number;
  roll?: number;
  size?: number;
}

/** Draws any number of soldiers, horses and arrows, which are listed anew for every frame. */
export class Crowd {
  readonly group = new Group();
  private readonly meshes = new Map<Troop, InstancedMesh>();
  private readonly dummy = new Object3D();

  constructor(material: Material) {
    this.dummy.rotation.order = 'YXZ';
    for (const troop of Object.keys(TROOPS) as Troop[]) {
      const mesh = new InstancedMesh(TROOPS[troop](), material, MOST[troop]);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.setColorAt(0, WHITE);
      mesh.castShadow = true;
      // It would be judged by wherever its first soldier stood.
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.meshes.set(troop, mesh);
      this.group.add(mesh);
    }
  }

  clear(): void {
    for (const mesh of this.meshes.values()) mesh.count = 0;
  }

  draw(troop: Troop, pose: Pose, color: Color = WHITE): void {
    const mesh = this.meshes.get(troop);
    if (!mesh || mesh.count >= MOST[troop]) return;
    const { x, y, z, yaw = 0, pitch = 0, roll = 0, size = 1 } = pose;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(pitch, yaw, roll);
    this.dummy.scale.setScalar(Math.max(size, 0.001));
    this.dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count, this.dummy.matrix);
    mesh.setColorAt(mesh.count, color);
    mesh.count++;
  }

  /** Hands what was drawn to the graphics card. */
  flush(): void {
    for (const mesh of this.meshes.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }
}

interface Spark {
  at: Vector3;
  speed: Vector3;
  color: Color;
  size: number;
  age: number;
  life: number;
  weight: number;
}

/** Dust, sparks and embers: little shards that fly, fall and shrink away. */
export class Sparks {
  readonly mesh = new InstancedMesh(new TetrahedronGeometry(0.03), new MeshBasicMaterial(), SPARKS);
  private flying: Spark[] = [];
  private readonly dummy = new Object3D();

  constructor() {
    this.mesh.setColorAt(0, WHITE);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  /** `weight` pulls them down, and lifts them when it is negative. */
  burst(
    at: Vector3,
    color: ColorRepresentation,
    { count = 12, force = 1, size = 1, life = 0.7, weight = 3 } = {},
  ): void {
    for (let i = 0; i < count && this.flying.length < SPARKS; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = force * (0.3 + Math.random() * 0.7);
      this.flying.push({
        at: at.clone(),
        speed: new Vector3(Math.cos(angle) * speed, Math.random() * force, Math.sin(angle) * speed),
        color: new Color(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.15),
        size: size * (0.5 + Math.random()),
        age: 0,
        life: life * (0.6 + Math.random() * 0.8),
        weight,
      });
    }
  }

  update(delta: number): void {
    this.flying = this.flying.filter((each) => (each.age += delta) < each.life);
    this.flying.forEach(({ at, speed, color, size, age, life, weight }, index) => {
      speed.y -= weight * delta;
      at.addScaledVector(speed, delta);
      this.dummy.position.copy(at);
      this.dummy.rotation.set(age * 7, age * 5 + index, 0);
      this.dummy.scale.setScalar(size * (1 - age / life) + 0.001);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(index, this.dummy.matrix);
      this.mesh.setColorAt(index, color);
    });
    this.mesh.count = this.flying.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
