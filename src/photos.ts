import { readImageFile } from './export';
import type { PhotoCredit, PhotoProvider, PhotoSettings } from './types';

export interface PhotoResult {
  url: string;
  credit: PhotoCredit;
}

export class PhotoError extends Error {}

type Orientation = 'portrait' | 'landscape' | 'square';

export function orientationFor(w: number, h: number): Orientation {
  if (h / w > 1.1) return 'portrait';
  if (w / h > 1.1) return 'landscape';
  return 'square';
}

export const PROVIDERS: Record<PhotoProvider, { name: string; keyUrl: string }> = {
  pexels: { name: 'Pexels', keyUrl: 'https://www.pexels.com/api/' },
  pixabay: { name: 'Pixabay', keyUrl: 'https://pixabay.com/api/docs/' },
};

export function photoKey(ps: PhotoSettings) {
  return ps.provider === 'pexels' ? ps.pexelsKey : ps.pixabayKey;
}

async function getJson(url: string, init?: RequestInit) {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new PhotoError('Could not reach the photo library. Check your connection.');
  }
  if (res.status === 401 || res.status === 403) throw new PhotoError('The photo library did not accept your key. Check it in Settings.');
  if (res.status === 429) throw new PhotoError('The photo library limit was reached for now. Try again in a while.');
  if (!res.ok) throw new PhotoError(`The photo library returned an error (${res.status}).`);
  return res.json();
}

/** Searches one free, watermark-free stock library and returns results in relevance order. */
export async function searchPhotos(ps: PhotoSettings, query: string, orientation: Orientation): Promise<PhotoResult[]> {
  const key = photoKey(ps);
  if (!key) throw new PhotoError(`Add a free ${PROVIDERS[ps.provider].name} key in Settings to add photos automatically.`);
  const q = encodeURIComponent(query.trim());
  if (ps.provider === 'pexels') {
    const data = await getJson(`https://api.pexels.com/v1/search?query=${q}&orientation=${orientation}&per_page=20`, {
      headers: { Authorization: key },
    });
    return (data.photos ?? []).map((p: { src: Record<string, string>; photographer: string; url: string }) => ({
      url: orientation === 'landscape' ? p.src.large2x ?? p.src.large : p.src.large2x ?? p.src.portrait,
      credit: { name: p.photographer, link: p.url, source: 'Pexels' },
    }));
  }
  const o = orientation === 'portrait' ? 'vertical' : orientation === 'landscape' ? 'horizontal' : 'all';
  const data = await getJson(
    `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${q}&image_type=photo&orientation=${o}&safesearch=true&per_page=20`,
  );
  return (data.hits ?? []).map((h: { largeImageURL: string; user: string; pageURL: string }) => ({
    url: h.largeImageURL,
    credit: { name: h.user, link: h.pageURL, source: 'Pixabay' },
  }));
}

/** Downloads a photo into the app (as a small JPEG), so it works offline, exports cleanly and is not hotlinked. */
export async function downloadPhoto(url: string): Promise<string> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    return await readImageFile(await res.blob());
  } catch {
    // Second try through an <img> element, which some image hosts allow when fetch is refused.
    try {
      return await new Promise<string>((resolve, reject) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => {
          const r = Math.min(1, 1600 / Math.max(im.width, im.height));
          const cv = document.createElement('canvas');
          cv.width = Math.round(im.width * r);
          cv.height = Math.round(im.height * r);
          cv.getContext('2d')!.drawImage(im, 0, 0, cv.width, cv.height);
          try {
            resolve(cv.toDataURL('image/jpeg', 0.86));
          } catch (e) {
            reject(e);
          }
        };
        im.onerror = reject;
        im.src = url;
      });
    } catch {
      throw new PhotoError('The photo library would not let this page download the photo. Try the other library in Settings.');
    }
  }
}

/** Finds and downloads a photo for a query, skipping photos already used in this carousel (by their page link). */
export async function fetchPhotoFor(
  ps: PhotoSettings,
  query: string,
  orientation: Orientation,
  skip: Set<string>,
  offset = 0,
): Promise<{ img: string; credit: PhotoCredit; url: string } | null> {
  const results = (await searchPhotos(ps, query, orientation)).filter((r) => !skip.has(r.credit.link));
  if (!results.length) return null;
  const pick = results[offset % results.length];
  return { img: await downloadPhoto(pick.url), credit: pick.credit, url: pick.url };
}
