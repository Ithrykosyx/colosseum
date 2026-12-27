import { CircleGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Vec } from '@/vulcan/engine/blocks';

/** Water welling up out of the ground, as far around the mark as it is going to shake. */
export class Pool {
  readonly mesh: Mesh<CircleGeometry, ShaderMaterial>;
  private readonly uniforms = {
    time: { value: 0 },
    /** How far the rings have run. It only ever adds up, so that a charge cannot make them jump. */
    flow: { value: 0 },
    charge: { value: 0 },
    shown: { value: 0 },
  };
  private readonly goal = new Vector3();

  constructor(radius: number) {
    this.mesh = new Mesh(
      new CircleGeometry(radius, 72).rotateX(-Math.PI / 2),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: `varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vAt; uniform float time; uniform float flow; uniform float charge; uniform float shown;
          void main() {
            float far = length(vAt);
            float around = atan(vAt.y, vAt.x);
            float shore = 0.94 + 0.03 * sin(around * 9.0 + time) + 0.02 * sin(around * 17.0 - time * 1.4);
            float inside = 1.0 - smoothstep(shore - 0.03, shore, far);
            float foam = smoothstep(shore - 0.09, shore - 0.03, far) * inside;
            float rings = pow(0.5 + 0.5 * sin(far * 16.0 - flow), 3.0);
            float glint = pow(0.5 + 0.5 * sin(vAt.x * 21.0 + sin(vAt.y * 13.0 + time) * 2.0), 9.0);
            vec3 color = mix(vec3(0.03, 0.25, 0.5), vec3(0.12, 0.6, 0.82), far);
            color += (rings * (0.12 + charge * 0.14) + glint * 0.16) * vec3(0.6, 0.95, 1.0);
            color = mix(color, vec3(0.88, 0.98, 1.0), foam * 0.8);
            gl_FragColor = vec4(color, inside * shown * (0.62 + foam * 0.3));
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.position.y = 0.04;
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  /** Follows the mark, or drains away when there is none. */
  show(at: Vec | null, charge: number, seconds: number): void {
    const { time, flow, shown, charge: swell } = this.uniforms;
    time.value += seconds * 0.6;
    flow.value += seconds * (1 + charge * 0.6);
    swell.value = charge;
    if (at) {
      this.goal.set(at[0], 0.04, at[2]);
      // It appears where it is wanted, and only then moves along.
      if (shown.value < 0.02) this.mesh.position.copy(this.goal);
      this.mesh.position.lerp(this.goal, seconds ? 0.35 : 1);
    }
    shown.value += ((at ? 1 : 0) - shown.value) * (seconds ? 0.16 : 1);
    this.mesh.visible = shown.value > 0.02;
  }
}
