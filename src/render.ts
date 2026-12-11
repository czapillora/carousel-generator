import { FONTS, SINGLE_WEIGHT, SIZES, THEMES, find } from './data';
import type { BrandKit, LookSettings, RenderColors, Slide } from './types';

export interface ResolvedLook {
  W: number;
  H: number;
  colors: RenderColors;
  head: string;
  headWeight: number;
  body: string;
  look: LookSettings;
  handle: string;
  logo: HTMLImageElement | null;
}

const imgCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImg(src: string): Promise<HTMLImageElement> {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = src;
    });
    imgCache.set(src, p);
    if (imgCache.size > 80) imgCache.delete(imgCache.keys().next().value as string);
  }
  return p;
}

export async function resolveLook(look: LookSettings, brand: BrandKit): Promise<ResolvedLook> {
  const size = find(SIZES, look.sizeId);
  const colors: RenderColors =
    look.themeId === 'brand'
      ? { bg: brand.bg, fg: brand.fg, accent: brand.accent, muted: brand.muted }
      : find(THEMES, look.themeId);
  let head: string, body: string, headWeight: number;
  if (look.fontId === 'brand') {
    head = brand.headFont;
    body = brand.bodyFont;
    headWeight = SINGLE_WEIGHT.has(head) ? 400 : 700;
  } else {
    const f = find(FONTS, look.fontId);
    head = f.head;
    body = f.body;
    headWeight = f.headWeight;
  }
  await ensureFonts(head, headWeight, body);
  let logo: HTMLImageElement | null = null;
  if (brand.logo) {
    try {
      logo = await loadImg(brand.logo);
    } catch {
      logo = null;
    }
  }
  return { W: size.w, H: size.h, colors, head, headWeight, body, look, handle: brand.handle, logo };
}

const fontLoads = new Map<string, Promise<unknown>>();
async function ensureFonts(head: string, headWeight: number, body: string) {
  const specs = [
    `${headWeight} 80px "${head}"`,
    `italic ${headWeight} 80px "${head}"`,
    `400 40px "${body}"`,
    `700 34px "${body}"`,
  ];
  await Promise.all(
    specs.map((s) => {
      let p = fontLoads.get(s);
      if (!p) {
        p = document.fonts.load(s).catch(() => undefined);
        fontLoads.set(s, p);
      }
      return p;
    }),
  );
}

type Ctx = CanvasRenderingContext2D;

function setSpacing(x: Ctx, px: number) {
  if ('letterSpacing' in x) (x as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`;
}

export function wrapLines(x: Ctx, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of String(text || '').split('\n')) {
    // Languages without spaces (Japanese, Chinese, Thai) wrap per character.
    const noSpaces = !/\s/.test(para.trim()) && para.length > 12;
    const tokens = noSpaces ? Array.from(para) : para.split(/\s+/).filter(Boolean);
    const joiner = noSpaces ? '' : ' ';
    let line = '';
    for (const w of tokens) {
      const test = line ? line + joiner + w : w;
      if (x.measureText(test).width > maxW && line) {
        out.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    out.push(line);
  }
  return out;
}

function baseTitlePx(t: string, kind: Slide['kind']) {
  const n = (t || '').length;
  let s = n <= 28 ? 104 : n <= 60 ? 88 : n <= 100 ? 72 : 60;
  if (kind === 'cover') s *= 1.12;
  if (kind === 'quote') s *= 0.9;
  return s;
}

function roundRect(x: Ctx, rx: number, ry: number, w: number, h: number, r: number) {
  x.beginPath();
  x.moveTo(rx + r, ry);
  x.arcTo(rx + w, ry, rx + w, ry + h, r);
  x.arcTo(rx + w, ry + h, rx, ry + h, r);
  x.arcTo(rx, ry + h, rx, ry, r);
  x.arcTo(rx, ry, rx + w, ry, r);
  x.closePath();
}

function drawCover(x: Ctx, im: HTMLImageElement, dx: number, dy: number, dw: number, dh: number) {
  const r = Math.max(dw / im.width, dh / im.height);
  const sw = dw / r, sh = dh / r;
  x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, dx, dy, dw, dh);
}

/** Draws one slide at full export resolution. Preview and every export share this. */
export function drawSlide(
  x: Ctx,
  rl: ResolvedLook,
  s: Slide,
  i: number,
  n: number,
  img: HTMLImageElement | null,
) {
  const { W, H, look } = rl;
  const unit = Math.min(W, H) / 1080; // scale for landscape
  const pad = Math.round(96 * unit);
  let { fg, accent, muted } = rl.colors;
  const bgImage = img && s.imgMode === 'background';

  x.save();
  x.textBaseline = 'top';
  x.fillStyle = rl.colors.bg;
  x.fillRect(0, 0, W, H);

  if (bgImage) {
    drawCover(x, img, 0, 0, W, H);
    x.fillStyle = 'rgba(0,0,0,0.58)';
    x.fillRect(0, 0, W, H);
    fg = '#FFFFFF';
    accent = '#FFD27A';
    muted = '#E8E8E8';
  } else {
    drawDecoration(x, look.decoration, W, H, pad, accent, unit);
  }

  const small = Math.round(34 * unit);
  const bodySize = Math.round(42 * unit * look.textScale);
  const center = look.align === 'center';
  const tx = center ? W / 2 : pad;
  const maxW = W - pad * 2;

  // Header: kicker + counter
  x.textAlign = 'left';
  setSpacing(x, 3 * unit);
  x.font = `700 ${small}px "${rl.body}", sans-serif`;
  x.fillStyle = accent;
  const kick = String(s.kicker || '').toUpperCase();
  const kickW = look.showNumbers ? maxW - small * 3 : maxW;
  x.fillText(fitOne(x, kick, kickW), pad, pad);
  setSpacing(x, 0);
  if (look.showNumbers) {
    x.font = `400 ${small}px "${rl.body}", sans-serif`;
    x.fillStyle = muted;
    x.textAlign = 'right';
    x.fillText(`${i + 1}/${n}`, W - pad, pad);
  }

  // Footer: logo + handle, swipe
  const footY = H - pad - small;
  x.textAlign = 'left';
  x.font = `400 ${small}px "${rl.body}", sans-serif`;
  x.fillStyle = muted;
  if (look.showHandle) {
    let hx = pad;
    if (rl.logo) {
      const d = Math.round(small * 1.6);
      const ly = footY + small / 2 - d / 2;
      x.save();
      x.beginPath();
      x.arc(pad + d / 2, ly + d / 2, d / 2, 0, Math.PI * 2);
      x.clip();
      drawCover(x, rl.logo, pad, ly, d, d);
      x.restore();
      hx += d + Math.round(16 * unit);
    }
    x.fillText(rl.handle || '', hx, footY);
  }
  if (look.showSwipe && i < n - 1) {
    x.textAlign = 'right';
    x.fillText('Swipe →', W - pad, footY);
  }
  if (look.showProgress) {
    const bh = Math.max(6, Math.round(10 * unit));
    x.globalAlpha = 0.25;
    x.fillStyle = muted;
    x.fillRect(0, H - bh, W, bh);
    x.globalAlpha = 1;
    x.fillStyle = accent;
    x.fillRect(0, H - bh, (W * (i + 1)) / n, bh);
  }

  // Body region
  let top = pad + small + Math.round(48 * unit);
  const bottom = footY - Math.round(48 * unit);
  if (img && s.imgMode === 'top') {
    const ih = Math.round((bottom - top) * 0.48);
    x.save();
    roundRect(x, pad, top, maxW, ih, Math.round(20 * unit));
    x.clip();
    drawCover(x, img, pad, top, maxW, ih);
    x.restore();
    top += ih + Math.round(40 * unit);
  }
  const availH = bottom - top;

  // Fit title + body to the space left
  let tSize = baseTitlePx(s.title, s.kind) * unit * look.textScale;
  let bSize = bodySize;
  const quoteMark = s.kind === 'quote';
  let tl: string[] = [], bl: string[] = [], blockH = 0, gap = 0, qH = 0;
  for (let k = 0; k < 14; k++) {
    x.font = `${quoteMark ? 'italic ' : ''}${rl.headWeight} ${tSize}px "${rl.head}", serif`;
    tl = wrapLines(x, s.title, maxW);
    x.font = `400 ${bSize}px "${rl.body}", sans-serif`;
    bl = s.body && s.body.trim() ? wrapLines(x, s.body, maxW) : [];
    gap = bl.length ? Math.round(32 * unit) : 0;
    qH = quoteMark ? Math.round(tSize * 1.1) : 0;
    const ctaH = s.kind === 'cta' ? Math.round(110 * unit) : 0;
    blockH = qH + tl.length * tSize * 1.08 + gap + bl.length * bSize * 1.4 + ctaH;
    if (blockH <= availH) break;
    tSize *= 0.92;
    bSize = Math.max(22 * unit, bSize * 0.95);
  }

  let y = top + Math.max(0, (availH - blockH) / 2);
  if (img && s.imgMode === 'top') y = top;
  x.textAlign = center ? 'center' : 'left';

  if (quoteMark) {
    x.font = `${rl.headWeight} ${Math.round(tSize * 2)}px "${rl.head}", serif`;
    x.fillStyle = accent;
    x.fillText('“', tx, y - tSize * 0.25);
    y += qH;
  }

  x.font = `${quoteMark ? 'italic ' : ''}${rl.headWeight} ${tSize}px "${rl.head}", serif`;
  x.fillStyle = fg;
  for (const l of tl) {
    x.fillText(l, tx, y);
    y += tSize * 1.08;
  }
  y += gap;
  x.font = `400 ${bSize}px "${rl.body}", sans-serif`;
  x.fillStyle = muted;
  for (const l of bl) {
    x.fillText(l, tx, y);
    y += bSize * 1.4;
  }

  if (s.kind === 'cta') {
    // A pill that reads like a button: follow / save prompt
    y += Math.round(36 * unit);
    const label = rl.handle ? `Follow ${rl.handle}` : 'Save & share';
    x.font = `700 ${small}px "${rl.body}", sans-serif`;
    const w = x.measureText(label).width + 64 * unit;
    const h = Math.round(74 * unit);
    const px = center ? W / 2 - w / 2 : pad;
    x.fillStyle = accent;
    roundRect(x, px, y, w, h, h / 2);
    x.fill();
    x.fillStyle = bgImage ? '#151515' : rl.colors.bg;
    x.textAlign = 'center';
    x.fillText(label, px + w / 2, y + (h - small) / 2);
  }
  x.restore();
}

function fitOne(x: Ctx, text: string, maxW: number) {
  if (x.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

function drawDecoration(x: Ctx, d: LookSettings['decoration'], W: number, H: number, pad: number, accent: string, unit: number) {
  if (d === 'none') return;
  x.save();
  x.fillStyle = accent;
  x.strokeStyle = accent;
  if (d === 'dots') {
    x.globalAlpha = 0.22;
    const step = Math.round(34 * unit), r = Math.max(2, 4 * unit);
    for (let cx = W - pad * 3.2; cx < W - pad * 0.4; cx += step) {
      for (let cy = pad * 1.8; cy < pad * 4.6; cy += step) {
        x.beginPath();
        x.arc(cx, cy, r, 0, Math.PI * 2);
        x.fill();
      }
    }
  } else if (d === 'frame') {
    x.globalAlpha = 0.5;
    x.lineWidth = Math.max(3, 5 * unit);
    const o = pad * 0.45;
    x.strokeRect(o, o, W - o * 2, H - o * 2);
  } else if (d === 'corner') {
    x.globalAlpha = 0.16;
    x.beginPath();
    x.arc(W, H, Math.min(W, H) * 0.42, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.arc(0, 0, Math.min(W, H) * 0.18, 0, Math.PI * 2);
    x.fill();
  }
  x.restore();
}

/** Renders a slide into a new full-size canvas. */
export async function renderSlideCanvas(rl: ResolvedLook, slides: Slide[], i: number): Promise<HTMLCanvasElement> {
  const cv = document.createElement('canvas');
  cv.width = rl.W;
  cv.height = rl.H;
  const s = slides[i];
  let img: HTMLImageElement | null = null;
  if (s.img) {
    try {
      img = await loadImg(s.img);
    } catch {
      img = null;
    }
  }
  drawSlide(cv.getContext('2d')!, rl, s, i, slides.length, img);
  return cv;
}
