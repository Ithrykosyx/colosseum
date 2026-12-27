import type { Vector3 } from 'three';
import type { Capsule, Territory } from '@/erebus/game/world';

const GRAVITY = 18;
/** How far a walker is pulled down each step to stay on uneven ground. */
const SNAP = 0.1;

/** Moves an upright capsule through the room, with gravity and sliding along walls. */
export class Walker {
  grounded = false;
  private fallSpeed = 0;

  constructor(
    readonly position: Vector3,
    readonly capsule: Capsule,
    private readonly room: Pick<Territory, 'resolve'>,
  ) {}

  /** Puts it somewhere else, at rest: a fall carried along would take it through the floor. */
  place(at: Vector3): void {
    this.position.copy(at);
    this.fallSpeed = 0;
  }

  move(velocityX: number, velocityZ: number, delta: number): void {
    this.fallSpeed = this.grounded ? 0 : this.fallSpeed + GRAVITY * delta;
    this.position.x += velocityX * delta;
    this.position.z += velocityZ * delta;
    this.position.y -= this.grounded ? SNAP : this.fallSpeed * delta;
    this.grounded = this.room.resolve(this.position, this.capsule);
  }
}

/** Slides `mover` out of `other`. Returns whether they were touching. */
export function separate(mover: Walker, other: Walker): boolean {
  const reach = mover.capsule.radius + other.capsule.radius;
  const x = mover.position.x - other.position.x;
  const z = mover.position.z - other.position.z;
  const distance = Math.hypot(x, z);
  const apart = Math.abs(mover.position.y - other.position.y);
  if (distance >= reach || apart >= (mover.capsule.height + other.capsule.height) / 2) return false;
  const scale = distance > 1e-6 ? reach / distance : 0;
  mover.position.x = other.position.x + (scale === 0 ? reach : x * scale);
  mover.position.z = other.position.z + z * scale;
  return true;
}
