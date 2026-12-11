import { renderSlideCanvas, type ResolvedLook } from './render';
import type { Slide } from './types';

export function slugify(t: string) {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'carousel';
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function toBlob(cv: HTMLCanvasElement, type = 'image/png', q?: number): Promise<Blob> {
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), type, q));
}

export async function exportPng(rl: ResolvedLook, slides: Slide[], i: number, base: string) {
  const cv = await renderSlideCanvas(rl, slides, i);
  saveBlob(await toBlob(cv), `${base}-slide-${i + 1}.png`);
}

export async function exportZip(rl: ResolvedLook, slides: Slide[], base: string, caption: string, onStep: (i: number) => void) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (let i = 0; i < slides.length; i++) {
    onStep(i);
    const cv = await renderSlideCanvas(rl, slides, i);
    zip.file(`${base}-slide-${String(i + 1).padStart(2, '0')}.png`, await toBlob(cv));
  }
  if (caption) zip.file('caption.txt', caption);
  saveBlob(await zip.generateAsync({ type: 'blob' }), `${base}-carousel.zip`);
}

/** A multi-page PDF: LinkedIn shows uploaded documents as a swipeable carousel. */
export async function exportPdf(rl: ResolvedLook, slides: Slide[], base: string, onStep: (i: number) => void) {
  const { jsPDF } = await import('jspdf');
  const wPt = rl.W * 0.75, hPt = rl.H * 0.75;
  const pdf = new jsPDF({ orientation: wPt > hPt ? 'landscape' : 'portrait', unit: 'pt', format: [wPt, hPt], compress: true });
  for (let i = 0; i < slides.length; i++) {
    onStep(i);
    const cv = await renderSlideCanvas(rl, slides, i);
    if (i > 0) pdf.addPage([wPt, hPt], wPt > hPt ? 'landscape' : 'portrait');
    pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, wPt, hPt);
  }
  saveBlob(pdf.output('blob'), `${base}-carousel.pdf`);
}

export type Transition = 'fade' | 'slide' | 'zoom';

export function videoSupported() {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
}

function pickMime(): { mime: string; ext: string } {
  const options = [
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  return options.find((o) => MediaRecorder.isTypeSupported(o.mime)) ?? { mime: '', ext: 'webm' };
}

/** Records the slides as an animated video with transitions, for Reels, TikTok or Stories. */
export async function exportVideo(
  rl: ResolvedLook,
  slides: Slide[],
  base: string,
  opts: { seconds: number; transition: Transition },
  onProgress: (pct: number) => void,
) {
  const frames: HTMLCanvasElement[] = [];
  for (let i = 0; i < slides.length; i++) frames.push(await renderSlideCanvas(rl, slides, i));

  const cv = document.createElement('canvas');
  cv.width = rl.W;
  cv.height = rl.H;
  const x = cv.getContext('2d')!;
  const fps = 30;
  const stream = cv.captureStream(fps);
  const { mime, ext } = pickMime();
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((res) => (rec.onstop = () => res()));

  const hold = opts.seconds * 1000;
  const trans = 600;
  const total = frames.length * hold + (frames.length - 1) * trans;

  const paint = (t: number) => {
    const per = hold + trans;
    const idx = Math.min(frames.length - 1, Math.floor(t / per));
    const local = t - idx * per;
    x.clearRect(0, 0, rl.W, rl.H);
    if (local <= hold || idx === frames.length - 1) {
      x.drawImage(frames[idx], 0, 0);
      return;
    }
    const p = easeInOut((local - hold) / trans);
    const a = frames[idx], b = frames[idx + 1];
    if (opts.transition === 'fade') {
      x.globalAlpha = 1;
      x.drawImage(a, 0, 0);
      x.globalAlpha = p;
      x.drawImage(b, 0, 0);
      x.globalAlpha = 1;
    } else if (opts.transition === 'slide') {
      x.drawImage(a, -rl.W * p, 0);
      x.drawImage(b, rl.W * (1 - p), 0);
    } else {
      x.drawImage(a, 0, 0);
      const s = 0.85 + 0.15 * p;
      x.globalAlpha = p;
      x.drawImage(b, (rl.W * (1 - s)) / 2, (rl.H * (1 - s)) / 2, rl.W * s, rl.H * s);
      x.globalAlpha = 1;
    }
  };

  paint(0);
  rec.start(250);
  const start = performance.now();
  await new Promise<void>((res) => {
    const tick = () => {
      const t = performance.now() - start;
      paint(Math.min(t, total));
      onProgress(Math.min(1, t / total));
      if (t >= total) res();
      else setTimeout(tick, 1000 / fps);
    };
    tick();
  });
  rec.stop();
  await done;
  saveBlob(new Blob(chunks, { type: mime || 'video/webm' }), `${base}-carousel.${ext}`);
}

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Reads an image file, shrinking it so projects stay small enough to save in the browser. */
export function readImageFile(file: File, maxSide = 1600, type = 'image/jpeg'): Promise<string> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const r = Math.min(1, maxSide / Math.max(im.width, im.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(im.width * r);
      cv.height = Math.round(im.height * r);
      cv.getContext('2d')!.drawImage(im, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      res(cv.toDataURL(type, 0.86));
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error('Could not read that image.'));
    };
    im.src = url;
  });
}
