import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Points,
  ShaderMaterial,
  SRGBColorSpace,
} from 'three';
import { VOICE_STRIDE, type PointBatch } from '@/erebus/game/sensing';
import { TINTS, VOICES, type CloudColors, type Rgb, type ScanColors } from '@/erebus/game/palette';
import { FRAGMENT_SHADER, VERTEX_SHADER } from '@/erebus/game/pointShader';

/** Point sizes were tuned at this viewport height. */
const REFERENCE_HEIGHT = 900;

export interface PointStyle {
  capacity: number;
  color: Rgb;
  /** Size in pixels at one metre. */
  size: number;
  maxSize: number;
  /** 0 is a crisp square, a measurement; 1 is a soft blot, an impression. */
  softness?: number;
  /** How quickly a soft point fades from its centre. */
  softFalloff?: number;
  seeThroughWalls?: boolean;
  /** Turns the cloud into expanding sound waves. */
  wave?: { speed: number; decay: number; hotScale: number };
}

function setColor(target: Color, [r, g, b]: Rgb): void {
  target.setRGB(r, g, b, SRGBColorSpace);
}

/**
 * One sense's points, in a ring buffer: the oldest are overwritten first. Each sense has its own,
 * because a ring only works when points expire in the order they were added.
 */
export class PointCloud {
  readonly object: Points<BufferGeometry, ShaderMaterial>;
  private readonly positions: BufferAttribute;
  private readonly details: BufferAttribute;
  private head = 0;
  private used = 0;

  constructor(private readonly style: PointStyle) {
    const { capacity, wave } = style;
    this.positions = new BufferAttribute(new Float32Array(capacity * 3), 3);
    this.details = new BufferAttribute(new Float32Array(capacity * 4), 4);
    this.positions.setUsage(DynamicDrawUsage);
    this.details.setUsage(DynamicDrawUsage);

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('details', this.details);
    geometry.setDrawRange(0, 0);

    const material = new ShaderMaterial({
      defines: { TINTS, VOICES, VOICE_STRIDE: VOICE_STRIDE.toFixed(1) },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: !style.seeThroughWalls,
      uniforms: {
        now: { value: 0 },
        brightness: { value: 1 },
        pixelScale: { value: 1 },
        pointSize: { value: style.size },
        maxPointSize: { value: style.maxSize },
        softness: { value: style.softness ?? 0 },
        softFalloff: { value: style.softFalloff ?? 4 },
        color: { value: new Color() },
        hotColor: { value: new Color() },
        alienColors: { value: Array.from({ length: VOICES }, () => new Color()) },
        alienScale: { value: 1 },
        hotScale: { value: wave?.hotScale ?? 0 },
        tints: { value: Array.from({ length: TINTS }, () => new Color()) },
        shockAt: { value: -1 },
        shockSpread: { value: 0 },
        waveSpeed: { value: wave?.speed ?? 0 },
        waveDecay: { value: wave?.decay ?? 0 },
      },
    });
    for (const target of [
      material.uniforms.color?.value as Color,
      ...(material.uniforms.tints?.value as Color[]),
    ]) {
      setColor(target, style.color);
    }

    this.object = new Points(geometry, material);
    // The points move without the bounding box knowing, so culling would hide them.
    this.object.frustumCulled = false;
  }

  /** Where the next point goes, and how many slots hold one. */
  get ring(): { head: number; used: number } {
    return { head: this.head, used: this.used };
  }

  add({ positions, intensities, waveDistances }: PointBatch, lifetime: number, now: number): void {
    const { capacity } = this.style;
    const skipped = Math.max(positions.length - capacity, 0);
    const count = positions.length - skipped;
    if (count === 0) return;

    for (let i = 0; i < count; i++) {
      const source = i + skipped;
      const slot = (this.head + i) % capacity;
      const point = positions[source];
      if (point) this.positions.setXYZ(slot, point.x, point.y, point.z);
      this.details.setXYZW(
        slot,
        now,
        lifetime,
        intensities[source] ?? 0,
        waveDistances?.[source] ?? 0,
      );
    }

    // Upload only what changed: one range, or two when the write wraps around.
    const beforeWrap = Math.min(count, capacity - this.head);
    for (const attribute of [this.positions, this.details]) {
      attribute.addUpdateRange(this.head * attribute.itemSize, beforeWrap * attribute.itemSize);
      if (count > beforeWrap) {
        attribute.addUpdateRange(0, (count - beforeWrap) * attribute.itemSize);
      }
      attribute.needsUpdate = true;
    }
    this.head = (this.head + count) % capacity;
    this.used = Math.min(this.used + count, capacity);
    this.object.geometry.setDrawRange(0, this.used);
  }

  clear(): void {
    this.head = 0;
    this.used = 0;
    this.object.geometry.setDrawRange(0, 0);
  }

  /** Removes the points that lie where `gone` says, such as in an area that has changed. */
  forget(gone: (x: number, z: number) => boolean): void {
    let any = false;
    for (let slot = 0; slot < this.used; slot++) {
      if (!gone(this.positions.getX(slot), this.positions.getZ(slot))) continue;
      this.details.setY(slot, 0);
      any = true;
    }
    if (!any) return;
    this.details.addUpdateRange(0, this.used * this.details.itemSize);
    this.details.needsUpdate = true;
  }

  setNow(now: number): void {
    this.set('now', now);
  }

  setBrightness(brightness: number): void {
    this.set('brightness', brightness);
  }

  setViewportHeight(pixels: number): void {
    this.set('pixelScale', pixels / REFERENCE_HEIGHT);
  }

  setColors({ base, loud, alien, alienScale }: CloudColors): void {
    const { uniforms } = this.object.material;
    setColor(uniforms.color?.value as Color, base);
    setColor(uniforms.hotColor?.value as Color, loud);
    const targets = uniforms.alienColors?.value as Color[];
    targets.forEach((target, voice) => setColor(target, alien[voice] ?? alien[0]));
    this.set('alienScale', alienScale);
  }

  setScanColors({ tints, item, itemScale }: ScanColors): void {
    const { uniforms } = this.object.material;
    const colors = uniforms.tints?.value as Color[];
    colors.forEach((target, index) => setColor(target, tints[index] ?? tints[0]));
    for (const target of uniforms.alienColors?.value as Color[]) setColor(target, item);
    this.set('alienScale', itemScale);
  }

  /** Makes everything there now scatter by up to `spread` metres, and vanish. */
  shock(now: number, spread: number): void {
    this.set('shockAt', now);
    this.set('shockSpread', spread);
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }

  private set(name: string, value: number): void {
    const uniform = this.object.material.uniforms[name];
    if (uniform) uniform.value = value;
  }
}
