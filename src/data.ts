import type { BrandKit, ContentSettings, FontPair, LookSettings, SizePreset, Theme } from './types';

export const THEMES: Theme[] = [
  { id: 'ink', name: 'Ink', bg: '#151515', fg: '#FFFFFF', accent: '#F5C84B', muted: '#C4C4C4' },
  { id: 'paper', name: 'Paper', bg: '#F6F2EA', fg: '#1C1B19', accent: '#A63A0C', muted: '#4F4C46' },
  { id: 'ocean', name: 'Ocean', bg: '#0E3A55', fg: '#FFFFFF', accent: '#8FD8FF', muted: '#CFE2EC' },
  { id: 'blush', name: 'Blush', bg: '#FBE8E4', fg: '#341B18', accent: '#9C1D4A', muted: '#5E413D' },
  { id: 'forest', name: 'Forest', bg: '#1F3B2D', fg: '#FFFFFF', accent: '#C7E59A', muted: '#CFDCD3' },
  { id: 'snow', name: 'Snow', bg: '#FFFFFF', fg: '#111111', accent: '#2445D6', muted: '#4A4A4A' },
  { id: 'sand', name: 'Sand', bg: '#EADBC4', fg: '#2B2118', accent: '#7A3E12', muted: '#4D3E30' },
  { id: 'plum', name: 'Plum', bg: '#2E1A3B', fg: '#FFFFFF', accent: '#F4A8E0', muted: '#D9CCE3' },
  { id: 'lemon', name: 'Lemon', bg: '#FFF1A8', fg: '#1E1B0B', accent: '#B03A00', muted: '#4A4426' },
  { id: 'mint', name: 'Mint', bg: '#DDF3E6', fg: '#0F2A1C', accent: '#0B6B3A', muted: '#3A5446' },
  { id: 'navy', name: 'Navy', bg: '#0B1533', fg: '#FFFFFF', accent: '#FF8A5B', muted: '#C9D0E3' },
  { id: 'clay', name: 'Clay', bg: '#963A1E', fg: '#FFFFFF', accent: '#FFE3A3', muted: '#F6DDD2' },
  { id: 'slate', name: 'Slate', bg: '#2B3440', fg: '#FFFFFF', accent: '#7FE0C3', muted: '#CDD5DE' },
  { id: 'lilac', name: 'Lilac', bg: '#E6E0FA', fg: '#1F1640', accent: '#5B2BD6', muted: '#46406A' },
  { id: 'cherry', name: 'Cherry', bg: '#8E1330', fg: '#FFFFFF', accent: '#FFD1DC', muted: '#F4D3DB' },
  { id: 'stone', name: 'Stone', bg: '#D9D7D2', fg: '#1A1A1A', accent: '#9A3412', muted: '#45433F' },
  { id: 'teal', name: 'Teal', bg: '#0F4C4C', fg: '#FFFFFF', accent: '#FFD166', muted: '#CFE3E3' },
  { id: 'peach', name: 'Peach', bg: '#FFD9C2', fg: '#3A1D10', accent: '#B4233A', muted: '#5C3B2C' },
  { id: 'charcoal', name: 'Charcoal', bg: '#232323', fg: '#F4F1EA', accent: '#FF5C39', muted: '#BDB8AE' },
  { id: 'sky', name: 'Sky', bg: '#D6ECFF', fg: '#0A2540', accent: '#0057B8', muted: '#35506B' },
];

export const SIZES: SizePreset[] = [
  { id: 'portrait', label: 'Portrait 4:5', w: 1080, h: 1350 },
  { id: 'square', label: 'Square 1:1', w: 1080, h: 1080 },
  { id: 'story', label: 'Story 9:16', w: 1080, h: 1920 },
  { id: 'landscape', label: 'Landscape 1.91:1', w: 1200, h: 628 },
];

export const FONT_FAMILIES = [
  'Inter',
  'Space Grotesk',
  'Poppins',
  'Montserrat',
  'Fraunces',
  'Playfair Display',
  'DM Serif Display',
  'Lora',
  'Archivo Black',
  'Bebas Neue',
];

/** Families that only ship one weight. */
export const SINGLE_WEIGHT = new Set(['DM Serif Display', 'Archivo Black', 'Bebas Neue']);

export const FONTS: FontPair[] = [
  { id: 'bold', label: 'Bold: Space Grotesk + Inter', head: 'Space Grotesk', headWeight: 700, body: 'Inter' },
  { id: 'editorial', label: 'Editorial: Fraunces + Inter', head: 'Fraunces', headWeight: 700, body: 'Inter' },
  { id: 'classic', label: 'Classic: DM Serif Display + Inter', head: 'DM Serif Display', headWeight: 400, body: 'Inter' },
  { id: 'clean', label: 'Clean: Inter only', head: 'Inter', headWeight: 800, body: 'Inter' },
  { id: 'friendly', label: 'Friendly: Poppins + Inter', head: 'Poppins', headWeight: 700, body: 'Inter' },
  { id: 'elegant', label: 'Elegant: Playfair Display + Lora', head: 'Playfair Display', headWeight: 700, body: 'Lora' },
  { id: 'loud', label: 'Loud: Archivo Black + Inter', head: 'Archivo Black', headWeight: 400, body: 'Inter' },
  { id: 'poster', label: 'Poster: Bebas Neue + Montserrat', head: 'Bebas Neue', headWeight: 400, body: 'Montserrat' },
];

export interface Template {
  id: string;
  label: string;
  kick: string;
  hook: (n: number, t: string) => string;
  sub: string;
  prefix?: string;
}

export const TEMPLATES: Template[] = [
  { id: 'tips', label: 'Tips list', kick: 'Tip', hook: (n, t) => `${n} ${t} tips that actually work`, sub: 'Swipe through, then save the one you need most.' },
  { id: 'steps', label: 'Step-by-step', kick: 'Step', hook: (n, t) => `How to nail your ${t} in ${n} steps`, sub: 'Follow them in order.' },
  { id: 'myths', label: 'Myth vs. truth', kick: 'Myth', hook: (n, t) => `${n} ${t} myths to stop believing`, sub: 'Swipe for the truth behind each one.', prefix: 'The truth: ' },
  { id: 'lessons', label: 'Lessons learned', kick: 'Lesson', hook: (n, t) => `${n} things I learned about ${t}`, sub: 'The hard way, so you don’t have to.' },
  { id: 'mistakes', label: 'Mistakes to avoid', kick: 'Mistake', hook: (n, t) => `${n} ${t} mistakes to avoid`, sub: 'Number 3 is the most common.' },
  { id: 'story', label: 'Story', kick: 'Part', hook: (_n, t) => `What ${t} taught me`, sub: 'A short story in slides.' },
];

export const AUTO = 'Match my prompt';

export const TONES = [AUTO, 'Friendly', 'Professional', 'Bold', 'Witty', 'Inspiring', 'Educational', 'Casual'];

export const LANGUAGES = [
  AUTO, 'English', 'Spanish', 'Portuguese', 'French', 'German', 'Italian', 'Dutch', 'Swedish', 'Danish',
  'Norwegian', 'Finnish', 'Polish', 'Turkish', 'Russian', 'Ukrainian', 'Arabic', 'Hebrew', 'Hindi',
  'Indonesian', 'Filipino (Tagalog)', 'Vietnamese', 'Thai', 'Japanese', 'Korean', 'Chinese (Simplified)',
  'Chinese (Traditional)',
];

export const DEFAULT_POINTS =
  'Lead with the role you want: Your headline should name the job you are aiming for, not just the last one you had.\n' +
  'Show results, not duties: Swap task lists for what changed because you were there.\n' +
  'Tailor the top third: Recruiters skim. Put your most relevant proof first.\n' +
  'Follow up once: A short, specific note after applying keeps you on the radar.';

export const DEFAULT_CONTENT: ContentSettings = {
  prompt: '',
  autoPhotos: true,
  autoLook: true,
  topic: 'job search',
  template: 'tips',
  points: DEFAULT_POINTS,
  cta: '',
  slideCount: 0,
  tone: AUTO,
  language: AUTO,
  audience: '',
  notes: '',
};

export const DEFAULT_LOOK: LookSettings = {
  themeId: 'ink',
  sizeId: 'portrait',
  fontId: 'bold',
  align: 'left',
  decoration: 'none',
  textScale: 1,
  showNumbers: true,
  showSwipe: true,
  showProgress: false,
  showHandle: true,
};

export const DEFAULT_BRAND: BrandKit = {
  name: '',
  handle: '@yourhandle',
  logo: '',
  bg: '#151515',
  fg: '#FFFFFF',
  accent: '#F5C84B',
  muted: '#C4C4C4',
  headFont: 'Space Grotesk',
  bodyFont: 'Inter',
};

export function find<T extends { id: string }>(list: T[], id: string): T {
  return list.find((x) => x.id === id) ?? list[0];
}
