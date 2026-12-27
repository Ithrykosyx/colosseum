/** `details` holds, per point: birth time, lifetime, intensity, and a signed wave distance or a tint. */
export const VERTEX_SHADER = /* glsl */ `
attribute vec4 details;

uniform float now;
uniform float brightness;
uniform float pixelScale;
uniform float pointSize;
uniform float maxPointSize;
uniform vec3 color;
uniform vec3 hotColor;
uniform vec3 alienColors[VOICES];
uniform float alienScale;
uniform float hotScale;
uniform vec3 tints[TINTS];
uniform float shockAt;
uniform float shockSpread;
uniform float waveSpeed;
uniform float waveDecay;

varying float vAlpha;
varying vec3 vColor;

const float FADE_POWER = 1.5;
const float ALIEN_FADE = 0.9;
const float CORE_RADIUS = 1.3;
const float CORE_HOLD = 1.7;
const float CORE_GAIN = 0.9;
const float SHOCK_TIME = 0.7;

// Three numbers from -1 to 1 that look random, but stay the same for a point.
vec3 scatter(vec3 seed) {
  vec3 mixed = vec3(
    dot(seed, vec3(127.1, 311.7, 74.7)),
    dot(seed, vec3(269.5, 183.3, 246.1)),
    dot(seed, vec3(113.5, 271.9, 124.6))
  );
  return fract(sin(mixed) * 43758.5453) * 2.0 - 1.0;
}

vec3 tintAt(float place) {
  int first = clamp(int(place), 0, TINTS - 1);
  int second = first + 1 < TINTS ? first + 1 : 0;
  return mix(tints[first], tints[second], fract(place));
}

void main() {
  float time = now - details.x;
  float age = time / max(details.y, 0.0001);
  float intensity = details.z;
  // Both a distance and a voice, packed together when the sound was heard.
  float waveDistance = mod(abs(details.w), VOICE_STRIDE);
  int voice = min(int(abs(details.w) / VOICE_STRIDE), VOICES - 1);
  bool alien = details.w < 0.0;
  bool visible = age >= 0.0 && age < 1.0;
  // A shock scatters whatever was already there, and it is gone within a moment.
  float shock = details.x <= shockAt ? clamp((now - shockAt) / SHOCK_TIME, 0.0, 1.0) : 0.0;
  visible = visible && shock < 1.0;

  // The whole wave plays out from data written once, when the sound was made.
  float gain = 1.0;
  if (waveSpeed > 0.0) {
    float behindFront = time * waveSpeed - waveDistance;
    visible = visible && behindFront >= 0.0;
    float shell = exp(-max(behindFront, 0.0) * waveDecay);
    float core = exp(-waveDistance / CORE_RADIUS) * (1.0 - clamp(time / CORE_HOLD, 0.0, 1.0));
    gain = max(shell, core * CORE_GAIN);
  }

  if (!visible) {
    // Outside the clip volume. A size of zero still lights a pixel on some drivers.
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 1.0;
    vAlpha = 0.0;
    vColor = color;
    return;
  }

  vec3 place = position + scatter(position) * shock * shockSpread;
  vec4 view = modelViewMatrix * vec4(place, 1.0);
  gl_Position = projectionMatrix * view;
  float size = clamp(pointSize / max(-view.z, 0.001), 1.0, maxPointSize);
  gl_PointSize = max(size * pixelScale * (alien ? alienScale : 1.0), 1.0);
  vAlpha = min(intensity * pow(1.0 - age, FADE_POWER) * brightness * gain, 1.0) * (1.0 - shock);
  // An item stays marked. Alien sound fades to the neutral base, not to blue: red to blue would pass through purple.
  vColor = alien
    ? mix(alienColors[voice], color, waveSpeed > 0.0 ? clamp(time / ALIEN_FADE, 0.0, 1.0) : 0.0)
    : waveSpeed > 0.0
      ? mix(color, hotColor, clamp(intensity * hotScale, 0.0, 1.0))
      : tintAt(details.w);
}
`;

export const FRAGMENT_SHADER = /* glsl */ `
uniform float softness;
uniform float softFalloff;

varying float vAlpha;
varying vec3 vColor;

void main() {
  float r = clamp(length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
  // Forced to zero at the rim, or overlapping points show up as a mosaic of squares.
  float blot = exp(-r * r * softFalloff) * (1.0 - smoothstep(0.72, 1.0, r));
  gl_FragColor = vec4(vColor, vAlpha * mix(1.0, blot, softness));
}
`;
