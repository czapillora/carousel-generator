import { DEFAULT_BRAND, DEFAULT_CONTENT, DEFAULT_LOOK } from './data';
import { buildFromPoints } from './generate';
import type { BrandKit, PhotoSettings, Project } from './types';

const PROJECT_KEY = 'carousel-studio.project.v1';
const BRAND_KEY = 'carousel-studio.brand.v1';
const API_KEY = 'carousel-studio.apikey';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function loadBrand(): BrandKit {
  return { ...DEFAULT_BRAND, ...(read<BrandKit>(BRAND_KEY) ?? {}) };
}

export function saveBrand(b: BrandKit): boolean {
  try {
    localStorage.setItem(BRAND_KEY, JSON.stringify(b));
    return true;
  } catch {
    return false;
  }
}

export function freshProject(handle: string): Project {
  return { content: { ...DEFAULT_CONTENT }, look: { ...DEFAULT_LOOK }, slides: buildFromPoints(DEFAULT_CONTENT, handle), caption: null };
}

export function loadProject(handle: string): Project {
  const p = read<Project>(PROJECT_KEY);
  if (!p || !Array.isArray(p.slides) || !p.slides.length) return freshProject(handle);
  return {
    content: { ...DEFAULT_CONTENT, ...p.content },
    look: { ...DEFAULT_LOOK, ...p.look },
    slides: p.slides,
    caption: p.caption ?? null,
  };
}

/** Returns 'ok', or 'no-photos' when photos had to be left out to fit the browser's storage. */
export function saveProject(p: Project): 'ok' | 'no-photos' | 'failed' {
  try {
    localStorage.setItem(PROJECT_KEY, JSON.stringify(p));
    return 'ok';
  } catch {
    try {
      localStorage.setItem(PROJECT_KEY, JSON.stringify({ ...p, slides: p.slides.map((s) => ({ ...s, img: '' })) }));
      return 'no-photos';
    } catch {
      return 'failed';
    }
  }
}

export function loadApiKey(): string {
  return localStorage.getItem(API_KEY) ?? sessionStorage.getItem(API_KEY) ?? '';
}

export function saveApiKey(key: string, remember: boolean) {
  localStorage.removeItem(API_KEY);
  sessionStorage.removeItem(API_KEY);
  if (!key) return;
  (remember ? localStorage : sessionStorage).setItem(API_KEY, key);
}

export function apiKeyRemembered() {
  return !!localStorage.getItem(API_KEY);
}

const PHOTO_KEY = 'carousel-studio.photos.v1';

export function loadPhotoSettings(): PhotoSettings {
  const p = read<PhotoSettings>(PHOTO_KEY);
  return { provider: 'pexels', pexelsKey: '', pixabayKey: '', ...(p ?? {}) };
}

export function savePhotoSettings(p: PhotoSettings) {
  try {
    localStorage.setItem(PHOTO_KEY, JSON.stringify(p));
  } catch {
    /* storage full: keys stay for this visit only */
  }
}
