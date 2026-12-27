export const FORMATS = ['png', 'jpeg'] as const;
export type FileFormat = (typeof FORMATS)[number];

const BEST = 0.95;
const WORST = 0.3;
const TRIES = 6;

type Encode = (quality: number) => Promise<Blob | null>;

/** The best quality below BEST that stays within `limit` bytes. Null if even the worst does not. */
export async function fitQuality(encode: Encode, limit: number): Promise<Blob | null> {
  let fitting = await encode(WORST);
  if (!fitting || fitting.size > limit) return null;
  let [low, high] = [WORST, BEST];
  for (let i = 0; i < TRIES; i++) {
    const middle = (low + high) / 2;
    const blob = await encode(middle);
    if (blob && blob.size <= limit) [fitting, low] = [blob, middle];
    else high = middle;
  }
  return fitting;
}

/** `limit` is in bytes. A PNG is always perfect, so it either fits or it does not. */
export async function encodeCanvas(
  canvas: HTMLCanvasElement,
  format: FileFormat,
  limit: number,
): Promise<{ blob: Blob } | { problem: 'failed' | 'tooLarge' }> {
  const encode: Encode = (quality) =>
    new Promise((resolve) => canvas.toBlob(resolve, `image/${format}`, quality));
  const first = await encode(BEST);
  if (!first) return { problem: 'failed' };
  if (first.size <= limit) return { blob: first };
  const blob = format === 'jpeg' ? await fitQuality(encode, limit) : null;
  return blob ? { blob } : { problem: 'tooLarge' };
}
