import type { Align, ContentSettings, Decoration, Slide } from './types';

export class AiError extends Error {}

export interface AiCarousel {
  topic: string;
  slides: Slide[];
  wantsPhoto: boolean[]; // per slide: should a stock photo be added
  look: { themeId: string; fontId: string; sizeId: string; align: Align; decoration: Decoration };
  caption: string;
}

/** Loads the Claude SDK only when someone writes with AI. */
export async function generateWithAI(apiKey: string, c: ContentSettings, handle: string, signal?: AbortSignal): Promise<AiCarousel> {
  const mod = await import('./claude');
  return mod.writeCarousel(apiKey, c, handle, signal);
}
