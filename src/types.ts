export type SlideKind = 'cover' | 'content' | 'quote' | 'cta';
export type ImageMode = 'background' | 'top';

export interface Slide {
  id: string;
  kind: SlideKind;
  kicker: string;
  title: string;
  body: string;
  img: string; // data URL, '' when none
  imgMode: ImageMode;
}

export interface Theme {
  id: string;
  name: string;
  bg: string;
  fg: string;
  accent: string;
  muted: string;
  premium?: boolean;
}

export interface SizePreset {
  id: string;
  label: string;
  w: number;
  h: number;
}

export interface FontPair {
  id: string;
  label: string;
  head: string;
  headWeight: number;
  body: string;
}

export type Align = 'left' | 'center';
export type Decoration = 'none' | 'dots' | 'frame' | 'corner';

export interface LookSettings {
  themeId: string; // 'brand' uses the brand kit colors
  sizeId: string;
  fontId: string; // 'brand' uses the brand kit fonts
  align: Align;
  decoration: Decoration;
  textScale: number; // 0.8 – 1.2
  showNumbers: boolean;
  showSwipe: boolean;
  showProgress: boolean;
  showHandle: boolean;
}

export interface BrandKit {
  name: string;
  handle: string;
  logo: string; // data URL
  bg: string;
  fg: string;
  accent: string;
  muted: string;
  headFont: string;
  bodyFont: string;
}

export interface ContentSettings {
  topic: string;
  template: string;
  points: string;
  cta: string;
  slideCount: number;
  tone: string;
  language: string;
  audience: string;
  notes: string;
}

export interface Project {
  content: ContentSettings;
  look: LookSettings;
  slides: Slide[];
  caption: string | null; // null = built automatically from the slides
}

export interface RenderColors {
  bg: string;
  fg: string;
  accent: string;
  muted: string;
}
