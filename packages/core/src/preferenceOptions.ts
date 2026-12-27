export const THEMES = ['dark', 'light'] as const;
export const VISION_MODES = [
  'default',
  'protanopia',
  'deuteranopia',
  'tritanopia',
  'achromatopsia',
] as const;
export const LOCALES = ['en', 'es', 'fr', 'sv', 'ja'] as const;

export type Theme = (typeof THEMES)[number];
export type VisionMode = (typeof VISION_MODES)[number];
export type Locale = (typeof LOCALES)[number];

export interface Preferences {
  theme: Theme;
  vision: VisionMode;
  locale: Locale;
}

export const DEFAULT_PREFERENCES: Preferences = { theme: 'dark', vision: 'default', locale: 'en' };

export const PREFERENCES_COOKIE = 'colosseum.preferences';

/** Runs in <head> before first paint, so a saved theme never flashes the default one. */
export const PREFERENCES_SCRIPT = `(function(){try{
var m=document.cookie.match(/(?:^|; )${PREFERENCES_COOKIE.replace('.', '\\.')}=([^;]*)/);
var p=m?JSON.parse(decodeURIComponent(m[1])):{};var d=document.documentElement.dataset;
if(${JSON.stringify(THEMES)}.indexOf(p.theme)>=0)d.theme=p.theme;
if(${JSON.stringify(VISION_MODES)}.indexOf(p.vision)>=0)d.vision=p.vision;
}catch(e){}})()`;
