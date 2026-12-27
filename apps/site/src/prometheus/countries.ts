import type { Picture } from '@/prometheus/engine/picture';

/** ISO 3166 codes, Kosovo, the European Union, the United Nations and the nations of the UK. */
export const COUNTRY_CODES = (
  'ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br ' +
  'bs bt bv bw by bz ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ' +
  'ec ee eg eh er es et fi fj fk fm fo fr ga gb gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw ' +
  'gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky ' +
  'kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv ' +
  'mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py ' +
  'qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st sv sx sy sz tc td tf tg ' +
  'th tj tk tl tm tn to tr tt tv tw tz ua ug um us uy uz va vc ve vg vi vn vu wf ws ye yt za zm ' +
  'zw xk eu un gb-eng gb-nir gb-sct gb-wls'
).split(' ');

export const UK_NATIONS = ['gb-eng', 'gb-nir', 'gb-sct', 'gb-wls'] as const;
export type UkNation = (typeof UK_NATIONS)[number];

/** Relative, so that it is found both on the app's own subdomain and under its folder. */
export const flagUrl = (code: string) => `flags/${code}.svg`;

/** The browser knows every country's name in every language. */
export function countryNames(
  locale: string,
  nations: (code: UkNation) => string,
): Map<string, string> {
  const regions = new Intl.DisplayNames([locale], { type: 'region' });
  const nameOf = (code: string) => {
    const nation = UK_NATIONS.find((each) => each === code);
    return nation ? nations(nation) : (regions.of(code.toUpperCase()) ?? code.toUpperCase());
  };
  return new Map(COUNTRY_CODES.map((code) => [code, nameOf(code)]));
}

const WIDTH = 320;
const HEIGHT = 240;
const loaded = new Map<string, Promise<Uint8ClampedArray>>();

async function drawFlag(code: string): Promise<Uint8ClampedArray> {
  const response = await fetch(flagUrl(code));
  if (!response.ok) throw new Error(`Flag ${code}: ${response.status}`);
  // Some browsers will not draw an SVG that does not say how large it is.
  const svg = (await response.text()).replace('<svg', `<svg width="${WIDTH}" height="${HEIGHT}"`);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('No 2D canvas');
    context.drawImage(image, 0, 0, WIDTH, HEIGHT);
    return context.getImageData(0, 0, WIDTH, HEIGHT).data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadFlag(code: string): Promise<Picture> {
  const pixels = loaded.get(code) ?? drawFlag(code);
  loaded.set(code, pixels);
  // A failure is forgotten, so that choosing the flag again tries again.
  pixels.catch(() => loaded.delete(code));
  return { width: WIDTH, height: HEIGHT, pixels: await pixels };
}
