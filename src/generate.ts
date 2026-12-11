import { TEMPLATES, find } from './data';
import type { ContentSettings, Slide, SlideKind } from './types';

export const newId = () => Math.random().toString(36).slice(2, 10);

export function makeSlide(kind: SlideKind, kicker: string, title: string, body: string): Slide {
  return { id: newId(), kind, kicker, title, body, img: '', imgMode: 'background' };
}

/** Builds slides from the key points, one per line, without AI. */
export function buildFromPoints(c: ContentSettings, handle: string): Slide[] {
  const tpl = find(TEMPLATES, c.template);
  const pts = c.points.split('\n').map((l) => l.trim()).filter(Boolean);
  const topic = c.topic.trim() || 'your topic';
  const slides = [makeSlide('cover', topic, tpl.hook(pts.length, topic), tpl.sub)];
  pts.forEach((p, i) => {
    const colon = p.indexOf(':');
    const title = colon > 0 ? p.slice(0, colon).trim() : p;
    let body = colon > 0 ? p.slice(colon + 1).trim() : '';
    if (body && tpl.prefix) body = tpl.prefix + body;
    slides.push(makeSlide('content', `${tpl.kick} ${i + 1}`, title, body));
  });
  slides.push(makeSlide('cta', 'Before you go', c.cta || 'Save this for later', handle ? `Follow ${handle} for more.` : ''));
  return slides;
}

export function buildCaption(slides: Slide[], topic: string, handle: string): string {
  if (!slides.length) return '';
  const n = slides.length;
  const mid = slides.slice(1, -1).map((s) => `→ ${s.title}`).join('\n');
  const tag = '#' + topic.replace(/[^\p{L}\p{N}]/gu, '');
  return (
    slides[0].title + '\n\n' + mid + '\n\n' + (n > 1 ? slides[n - 1].title : '') +
    (handle ? `\nFollow ${handle} for more.` : '') +
    (tag.length > 1 ? `\n\n${tag} #carousel` : '')
  );
}
