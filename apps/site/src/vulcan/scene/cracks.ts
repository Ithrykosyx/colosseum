import { Vector3, type MeshStandardMaterial } from 'three';
import type { Vec } from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import { NOISE } from '@/vulcan/scene/noise';

const CRACKS = `
    varying vec3 vSpot;
    uniform vec3 crackFrom; uniform vec3 crackOut; uniform float crackReach; uniform float crackSeed;
    ${NOISE}
    vec3 bend(vec3 p) { return vec3(noise(p), noise(p + 31.4), noise(p + 67.9)) - 0.5; }
    /** How open one crack is here, and on which of its sides this is. */
    vec2 split(vec2 at, float angle, float reach, float wide, float pixel) {
      vec2 way = vec2(cos(angle), sin(angle));
      float along = dot(at, way);
      float off = dot(at, vec2(-way.y, way.x));
      // Along the surface, or a crack that meets it at a slant would be a wide blot.
      off *= pixel / max(fwidth(off), pixel * 0.12);
      float soft = max(pixel * 0.6, 0.002);
      if (along < 0.0 || along > reach) return vec2(0.0);
      float open = wide * (1.0 - 0.85 * along / reach);
      float deep = (1.0 - smoothstep(open - soft, open + soft, abs(off))) * min(1.0, open / soft);
      float lip = (1.0 - smoothstep(open, open * 2.6 + soft, abs(off))) * sign(off);
      return vec2(deep, lip);
    }
    /** Darkness and light of all cracks. They cut through the block, so they turn its corners. */
    vec2 cracks(vec3 p) {
      float pixel = length(fwidth(p));
      vec3 q = p - crackFrom;
      q += bend(p * 1.9 + crackSeed) * 0.42 + bend(p * 6.0 + crackSeed) * 0.13 + bend(p * 19.0) * 0.045;
      vec3 side = normalize(abs(crackOut.y) > 0.5 ? cross(crackOut, vec3(1, 0, 0)) : cross(crackOut, vec3(0, 1, 0)));
      vec2 at = vec2(dot(q, side), dot(q, cross(crackOut, side)));
      float ragged = 0.45 + 1.1 * noise(p * 9.0 + crackSeed);
      vec2 sum = vec2(0.0);
      for (int i = 0; i < 6; i++) {
        vec3 own = vec3(float(i) * 3.7, crackSeed, 1.3);
        float one = hash(own); float two = hash(own + 5.1); float three = hash(own + 9.7);
        float angle = (float(i) + 0.75 * one) * 1.0472 + crackSeed;
        float reach = crackReach * (i < 3 ? 1.0 : 0.35 + 0.4 * two);
        float wide = (i < 3 ? 0.026 : 0.015) * ragged;
        vec2 trunk = split(at, angle, reach, wide, pixel);
        vec2 fork = at - vec2(cos(angle), sin(angle)) * reach * (0.18 + 0.3 * three);
        float turn = (0.45 + 0.5 * two) * (one < 0.5 ? -1.0 : 1.0);
        vec2 limb = split(fork, angle + turn, reach * 0.5, wide * 0.6, pixel);
        sum.x = max(sum.x, max(trunk.x, limb.x));
        sum.y += trunk.y + limb.y * 0.6;
      }
      return vec2(sum.x, clamp(sum.y, -1.0, 1.0));
    }`;

/** Splits a material open around where it was `struck`, as a block of that `size` sees it. */
export function split(
  material: MeshStandardMaterial,
  struck: Vec,
  size: Vec,
  seed: number,
): MeshStandardMaterial {
  const past = struck.map((each, i) => Math.abs(each) - nth(size, i) / 2);
  const facing = past.indexOf(Math.max(...past));
  const out = new Vector3().setComponent(facing, nth(struck, facing) < 0 ? -1 : 1);
  // On the side that was struck, and far enough from its edges to split all of it.
  const from = struck.map((each, i) => {
    const most = nth(size, i) * (i === facing ? 0.5 : 0.3);
    return Math.min(most, Math.max(-most, each));
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      crackFrom: { value: new Vector3(...from) },
      crackOut: { value: out },
      crackReach: { value: Math.min(3.2, Math.hypot(...size) * 0.85) },
      crackSeed: { value: seed },
    });
    shader.vertexShader = `varying vec3 vSpot;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vSpot = position;',
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${CRACKS}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 torn = cracks(vSpot);
        diffuseColor.rgb *= 1.0 + torn.y * 0.16;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.015, 0.013), torn.x * 0.94);`,
      );
  };
  // One program serves every cracked block.
  material.customProgramCacheKey = () => 'cracked';
  return material;
}
