import { MathUtils, PerspectiveCamera, Vector3 } from 'three';

/** Room kept free around the land for what lies over the map, in pixels. */
export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface Extent {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Peace is seen from far away through a long lens, so that it looks almost flat. */
const LOOKS = {
  peace: { fov: 9, tilt: 56 },
  war: { fov: 34, tilt: 43 },
} as const;
export const ZOOM_STEP = 1.35;
/** Three steps closer than the whole land is close enough. */
const ZOOM = { min: 0.6, max: ZOOM_STEP ** 3 };
/** Pixels from the middle of a tile to its corner, when a small map is shown whole. */
const LARGEST = 105;
const ease = (from: number, to: number, share: number) => from + (to - from) * share;

/** Where the land is seen from. It works without anything being drawn, so marks can always be placed. */
export class Rig {
  readonly camera = new PerspectiveCamera(LOOKS.peace.fov, 1, 1, 2000);
  /** From 0 in peace to 1 in war. */
  war = 0;
  /** Raised whenever anything that is placed over the map has to move. */
  version = 0;
  /** What it is all drawn in. */
  private frameElement: Element | null = null;
  private width = 1;
  private height = 1;
  private margins: Margins = { top: 0, right: 0, bottom: 0, left: 0 };
  private extent: Extent = { left: -1, right: 1, top: -1, bottom: 1 };
  private view = { x: 0, z: 0, zoom: 1, turn: 0 };
  /** What is shown, which follows `view` and `extent` with a little delay. */
  private shown = { x: 0, z: 0, scale: 1, turn: 0 };
  private fresh = true;
  private shake = 0;

  resize(element: Element, margins: Margins): void {
    const { clientWidth: width, clientHeight: height } = element;
    this.frameElement = element;
    Object.assign(this, { width: Math.max(width, 1), height: Math.max(height, 1), margins });
    this.fresh = true;
  }

  frame(extent: Extent): void {
    this.extent = extent;
  }

  reset(): void {
    this.view = { x: 0, z: 0, zoom: 1, turn: 0 };
  }

  /** Moves the land by so many pixels. */
  pan(dx: number, dy: number): void {
    const { x, z } = this.toGround(dx, dy);
    this.view.x -= x;
    this.view.z -= z;
  }

  turn(angle: number): void {
    this.view.turn += angle;
  }

  /**
   * Keeps what lies under a point where it is, which is measured from the middle in pixels. Once the
   * whole land is in view, it comes back to the middle.
   */
  zoom(factor: number, x = 0, y = 0): void {
    const zoom = MathUtils.clamp(this.view.zoom * factor, ZOOM.min, ZOOM.max);
    const ground = this.toGround(x, y);
    const share = 1 - this.view.zoom / zoom;
    this.view.x += ground.x * share;
    this.view.z += ground.z * share;
    this.view.zoom = zoom;
    if (zoom <= 1) Object.assign(this.view, { x: 0, z: 0 });
  }

  /** From a point of the page to pixels from the corner of the drawing. */
  private onDrawing(clientX: number, clientY: number): { x: number; y: number } {
    const { left = 0, top = 0 } = this.frameElement?.getBoundingClientRect() ?? {};
    return { x: clientX - left, y: clientY - top };
  }

  /** From a point of the page to pixels from the middle of what is free of margins. */
  fromMiddle(clientX: number, clientY: number): { x: number; y: number } {
    const { x, y } = this.onDrawing(clientX, clientY);
    const { left, right, top, bottom } = this.margins;
    return { x: x - (this.width + left - right) / 2, y: y - (this.height + top - bottom) / 2 };
  }

  jolt(strength: number): void {
    this.shake = Math.max(this.shake, strength);
  }

  /** `still` skips to where everything will be. */
  update(delta: number, still: boolean): void {
    const goal = this.goal();
    const share = still || this.fresh ? 1 : 1 - Math.exp(-delta * 11);
    const { shown } = this;
    const before = `${shown.x},${shown.z},${shown.scale},${shown.turn},${this.war},${this.shake}`;
    for (const key of ['x', 'z', 'scale', 'turn'] as const) {
      const near = Math.abs(goal[key] - shown[key]) < 1e-4;
      shown[key] = near ? goal[key] : ease(shown[key], goal[key], share);
    }
    this.shake = still || this.shake < 0.002 ? 0 : this.shake * Math.exp(-delta * 7);
    const after = `${shown.x},${shown.z},${shown.scale},${shown.turn},${this.war},${this.shake}`;
    if (before === after && !this.fresh) return;
    this.fresh = false;
    this.version++;
    this.place();
  }

  /** Where a point of the scene is seen, in pixels from the corner of the drawing. */
  project(point: Vector3): { x: number; y: number } {
    const { x, y } = point.clone().project(this.camera);
    return { x: ((x + 1) / 2) * this.width, y: ((1 - y) / 2) * this.height };
  }

  /** The ground that is seen at a point of the page. */
  ground(clientX: number, clientY: number, height: number): Vector3 | null {
    const { x, y } = this.onDrawing(clientX, clientY);
    const { position } = this.camera;
    const ndc = new Vector3((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5);
    const ray = ndc.unproject(this.camera).sub(position);
    if (ray.y >= 0) return null;
    return ray.multiplyScalar((height - position.y) / ray.y).add(position);
  }

  get scale(): number {
    return this.shown.scale;
  }

  private get look() {
    const { peace, war } = LOOKS;
    // Slow at both ends, for it is a long way.
    const share = MathUtils.smootherstep(this.war, 0, 1);
    return {
      fov: ease(peace.fov, war.fov, share),
      tilt: MathUtils.degToRad(ease(peace.tilt, war.tilt, share)),
    };
  }

  private goal(): typeof this.shown {
    const { left, right, top, bottom } = this.extent;
    const { margins, view } = this;
    const room = {
      x: Math.max(this.width - margins.left - margins.right, 80),
      y: Math.max(this.height - margins.top - margins.bottom, 80),
    };
    // What is near looks larger once the lens is short, and needs that much more room.
    const depth = (bottom - top) * Math.sin(this.look.tilt) * (1 + 0.12 * this.war) + 0.5;
    const fit = Math.min(
      room.x / ((right - left) * (1 + 0.08 * this.war)),
      room.y / depth,
      LARGEST,
    );
    return {
      x: (left + right) / 2 + view.x,
      z: (top + bottom) / 2 + view.z,
      scale: fit * view.zoom,
      turn: view.turn,
    };
  }

  private toGround(dx: number, dy: number): { x: number; z: number } {
    const { scale, turn } = this.shown;
    const [across, along] = [dx / scale, dy / scale / Math.sin(this.look.tilt)];
    return {
      x: across * Math.cos(turn) + along * Math.sin(turn),
      z: along * Math.cos(turn) - across * Math.sin(turn),
    };
  }

  private place(): void {
    const { camera, shown, width, height, margins } = this;
    const { fov, tilt } = this.look;
    const far = height / 2 / Math.tan(MathUtils.degToRad(fov / 2)) / shown.scale;
    const flat = Math.cos(tilt) * far;
    const quake = () => (Math.random() - 0.5) * this.shake;
    camera.fov = fov;
    camera.aspect = width / height;
    camera.near = far * 0.1;
    camera.far = far * 3 + 60;
    camera.position.set(
      shown.x + Math.sin(shown.turn) * flat + quake(),
      Math.sin(tilt) * far + quake(),
      shown.z + Math.cos(shown.turn) * flat,
    );
    camera.lookAt(shown.x, 0, shown.z);
    // The middle of the land belongs in the middle of what is free.
    const [x, y] = [(margins.right - margins.left) / 2, (margins.bottom - margins.top) / 2];
    camera.setViewOffset(width, height, x, y, width, height);
    camera.updateMatrixWorld();
  }
}
