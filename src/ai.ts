import type { ContentSettings, Slide } from './types';

export class AiError extends Error {}

/** Loads the Claude SDK only when someone writes with AI. */
export async function generateWithAI(apiKey: string, c: ContentSettings, handle: string, signal?: AbortSignal): Promise<{ slides: Slide[]; caption: string }> {
  const mod = await import('./claude');
  return mod.writeCarousel(apiKey, c, handle, signal);
}
