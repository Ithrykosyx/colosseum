import { Euler, Quaternion, Vector3 } from 'three';
import type { Sound } from '@/erebus/game/sensing';
import { separate, Walker } from '@/erebus/game/walker';
import type { World } from '@/erebus/game/world';

const SPEED = 3;
const EYE_HEIGHT = 0.75;
const PITCH_LIMIT = (89 * Math.PI) / 180;
const STEP_DISTANCE = 0.85;
/** A shove throws the player back, and spoils their footing and their aim while it lasts. */
const SHOVE_SPEED = 7;
const SHOVE_DRAG = 5;
const STAGGER_TIME = 1.3;
const STAGGER_ROLL = 0.3;
const STAGGER_PITCH = 0.16;
const STEP = { loudness: 0.55, radius: 5 } as const;

/** Each axis runs from -1 to 1. */
export interface MoveInput {
  right: number;
  forward: number;
}

export class Player {
  readonly body: Walker;
  private yaw = 0;
  private pitch = 0;
  private sinceStep = 0;
  private readonly thrown = new Vector3();
  private stagger = 0;
  private staggerStrength = 0;

  constructor(
    world: Pick<World, 'resolve' | 'spawn'>,
    private readonly emit: (sound: Sound) => void,
    /** Whether the view must be kept from lurching. */
    private readonly isCalm: () => boolean = () => false,
  ) {
    this.body = new Walker(world.spawn.clone(), { radius: 0.35, height: 1.8 }, world);
  }

  get eye(): Vector3 {
    return this.body.position.clone().setY(this.body.position.y + EYE_HEIGHT);
  }

  get view(): Quaternion {
    const lurch = this.isCalm() ? 0 : (this.stagger / STAGGER_TIME) ** 2 * this.staggerStrength;
    const time = STAGGER_TIME - this.stagger;
    const pitch = this.pitch - Math.sin(time * 7) * STAGGER_PITCH * lurch;
    const roll = Math.sin(time * 9) * STAGGER_ROLL * lurch;
    return new Quaternion().setFromEuler(new Euler(pitch, this.yaw, roll, 'YXZ'));
  }

  /** Straight ahead, level with the ground. */
  get heading(): Vector3 {
    return new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  look(right: number, down: number): void {
    this.yaw -= right;
    this.pitch = Math.min(Math.max(this.pitch - down, -PITCH_LIMIT), PITCH_LIMIT);
  }

  /** `strength` runs from 0 to 1. */
  shove(from: Vector3, strength: number): void {
    const away = this.body.position.clone().sub(from).setY(0);
    if (away.lengthSq() < 1e-6) away.copy(this.heading).negate();
    this.thrown.copy(away.normalize()).multiplyScalar(SHOVE_SPEED * strength);
    this.stagger = STAGGER_TIME;
    this.staggerStrength = strength;
  }

  update(delta: number, input: MoveInput, obstacles: readonly Walker[]): void {
    const { position } = this.body;
    const before = position.clone();
    const length = Math.max(Math.hypot(input.right, input.forward), 1);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    this.stagger = Math.max(0, this.stagger - delta);
    this.thrown.multiplyScalar(Math.max(0, 1 - SHOVE_DRAG * delta));
    const speed = (SPEED * (1 - (this.stagger / STAGGER_TIME) * this.staggerStrength)) / length;
    this.body.move(
      (input.right * cos - input.forward * sin) * speed + this.thrown.x,
      (-input.right * sin - input.forward * cos) * speed + this.thrown.z,
      delta,
    );
    for (const obstacle of obstacles) separate(this.body, obstacle);

    if (!this.body.grounded) return;
    // By distance, not time, so steps stay in time with actual movement.
    this.sinceStep += position.distanceTo(before);
    if (this.sinceStep < STEP_DISTANCE) return;
    this.sinceStep = 0;
    this.emit({ origin: position.clone().setY(position.y - 0.85), ...STEP, byPlayer: true });
  }
}
