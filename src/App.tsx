import { useEffect, useMemo, useRef, useState } from 'react';
import { BrandKitDialog, Check, SettingsDialog, SlideCanvas } from './components';
import { AUTO, FONTS, LANGUAGES, SIZES, TEMPLATES, THEMES, TONES, find } from './data';
import { exportPdf, exportPng, exportVideo, exportZip, readImageFile, slugify, videoSupported, type Transition } from './export';
import { AiError, generateWithAI } from './ai';
import { PhotoError, fetchPhotoFor, orientationFor, photoKey } from './photos';
import { buildCaption, buildFromPoints, makeSlide, newId } from './generate';
import { resolveLook, type ResolvedLook } from './render';
import { apiKeyRemembered, freshProject, loadApiKey, loadBrand, loadPhotoSettings, loadProject, saveApiKey, saveBrand, savePhotoSettings, saveProject } from './storage';
import type { BrandKit, ContentSettings, Decoration, LookSettings, Project, Slide, SlideKind } from './types';

type Status = { text: string; error?: boolean };

export default function App() {
  const [brand, setBrand] = useState<BrandKit>(loadBrand);
  const [project, setProject] = useState<Project>(() => loadProject(loadBrand().handle));
  const [sel, setSel] = useState(0);
  const [status, setStatus] = useState<Status>({ text: '' });
  const [rl, setRl] = useState<ResolvedLook | null>(null);
  const [apiKey, setApiKey] = useState(loadApiKey);
  const [photoSettings, setPhotoSettings] = useState(loadPhotoSettings);
  const searchRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'ai' | 'points'>('ai');
  const [busy, setBusy] = useState<'' | 'ai' | 'export'>('');
  const [progress, setProgress] = useState<number | null>(null);
  const [brandOpen, setBrandOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [photoQuery, setPhotoQuery] = useState('');
  const [videoSecs, setVideoSecs] = useState(3);
  const [transition, setTransition] = useState<Transition>('slide');
  const abortRef = useRef<AbortController | null>(null);

  const { content, look, slides } = project;
  const n = slides.length;
  const cur = Math.min(sel, n - 1);
  const s0 = slides[cur];
  const base = slugify(content.topic || 'carousel');
  const autoCaption = useMemo(() => buildCaption(slides, content.topic, brand.handle), [slides, content.topic, brand.handle]);
  const caption = project.caption ?? autoCaption;
  const size = find(SIZES, look.sizeId);

  // Resolve colors, fonts and logo whenever the look or the brand kit changes.
  useEffect(() => {
    let live = true;
    resolveLook(look, brand).then((r) => live && setRl(r));
    return () => {
      live = false;
    };
  }, [look, brand]);

  // Autosave the project in this browser.
  const warnedRef = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => {
      const r = saveProject(project);
      if (r !== 'ok' && !warnedRef.current) {
        warnedRef.current = true;
        setStatus({ text: 'Your photos are too big to keep in this browser, so they will not be there next time you open the app. Everything else is saved.', error: true });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [project]);

  const say = (text: string, error = false) => setStatus({ text, error });
  const setContent = (patch: Partial<ContentSettings>) => setProject((p) => ({ ...p, content: { ...p.content, ...patch } }));
  const setLook = (patch: Partial<LookSettings>) => setProject((p) => ({ ...p, look: { ...p.look, ...patch } }));
  const setSlides = (slides: Slide[], nextSel = cur) => {
    setProject((p) => ({ ...p, slides }));
    setSel(Math.max(0, Math.min(nextSel, slides.length - 1)));
  };
  const updSlide = (patch: Partial<Slide>) => setSlides(slides.map((s, i) => (i === cur ? { ...s, ...patch } : s)));

  // ---- Content ----
  const generateFromPoints = () => {
    setProject((p) => ({ ...p, slides: buildFromPoints(p.content, brand.handle), caption: null }));
    setSel(0);
    say('Slides built from your points.');
  };

  const photosReady = !!photoKey(photoSettings);

  /** Fills slides with stock photos, one at a time, so the preview updates as they arrive. */
  const addPhotos = async (target: Slide[], wanted: boolean[], sizeId: string, signal: AbortSignal) => {
    const sz = find(SIZES, sizeId);
    const orient = orientationFor(sz.w, sz.h);
    const used = new Set<string>();
    const todo = target.filter((_, i) => wanted[i]);
    let added = 0;
    let lastError = '';
    for (let k = 0; k < todo.length; k++) {
      if (signal.aborted) break;
      const s = todo[k];
      say(`Adding photos: ${k + 1} of ${todo.length}…`);
      try {
        const got = await fetchPhotoFor(photoSettings, s.photoQuery || s.title, orient, used);
        if (!got) continue;
        used.add(got.credit.link);
        added++;
        setProject((p) => ({
          ...p,
          slides: p.slides.map((x) => (x.id === s.id ? { ...x, img: got.img, credit: got.credit, photoOffset: 0 } : x)),
        }));
      } catch (e) {
        lastError = e instanceof PhotoError ? e.message : 'A photo could not be added.';
        if (e instanceof PhotoError && /key|reach|limit|would not let/.test(e.message)) break;
      }
      setProgress((k + 1) / todo.length);
    }
    return { added, total: todo.length, lastError };
  };

  const generateAI = async () => {
    if (!apiKey) {
      setSettingsOpen(true);
      say('Add your Anthropic API key in Settings to create carousels from a prompt.');
      return;
    }
    if (!content.prompt.trim()) {
      say('Describe the carousel you want in the prompt box first.', true);
      document.getElementById('prompt')?.focus();
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy('ai');
    say('Planning your carousel: slides, photos and look…');
    try {
      const out = await generateWithAI(apiKey, content, brand.handle, ctrl.signal);
      const sizeId = content.autoLook ? out.look.sizeId : look.sizeId;
      setProject((p) => ({
        ...p,
        content: { ...p.content, topic: out.topic || p.content.topic },
        look: content.autoLook ? { ...p.look, ...out.look } : p.look,
        slides: out.slides,
        caption: out.caption,
      }));
      setSel(0);
      const wantsAny = out.wantsPhoto.some(Boolean);
      if (!wantsAny) {
        say(`Done: ${out.slides.length} slides and a caption.`);
      } else if (!photosReady) {
        say(`Done: ${out.slides.length} slides and a caption. To add stock photos automatically, add a free Pexels or Pixabay key in Settings, then press “Add photos to empty slides”.`);
      } else {
        setProgress(0);
        const r = await addPhotos(out.slides, out.wantsPhoto, sizeId, ctrl.signal);
        say(
          r.added === r.total
            ? `Done: ${out.slides.length} slides with ${r.added} stock photos, plus a caption.`
            : `Done: ${out.slides.length} slides with ${r.added} of ${r.total} photos. ${r.lastError || 'Some searches found nothing.'}`,
          r.added < r.total && !!r.lastError,
        );
      }
    } catch (e) {
      say(e instanceof AiError ? e.message : 'Something went wrong while writing. Please try again.', true);
    } finally {
      setBusy('');
      setProgress(null);
      abortRef.current = null;
    }
  };

  /** Adds photos to every slide that has a photo search but no photo yet. */
  const addMissingPhotos = async () => {
    if (!photosReady) {
      setSettingsOpen(true);
      say('Add a free Pexels or Pixabay key in Settings to add photos.');
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy('ai');
    setProgress(0);
    const wanted = slides.map((s) => !s.img);
    const withQueries = slides.map((s) => ({ ...s, photoQuery: s.photoQuery || s.title }));
    const r = await addPhotos(withQueries, wanted, look.sizeId, ctrl.signal);
    say(r.added ? `Added ${r.added} photo${r.added === 1 ? '' : 's'}.` : r.lastError || 'No photos found.', !r.added);
    setBusy('');
    setProgress(null);
    abortRef.current = null;
  };

  /** Swaps the selected slide's photo for the next search result. */
  const anotherPhoto = async (query: string) => {
    if (!photosReady) {
      setSettingsOpen(true);
      say('Add a free Pexels or Pixabay key in Settings to find photos.');
      return;
    }
    const slide = s0;
    const q = query.trim() || slide.photoQuery || slide.title;
    const offset = q === slide.photoQuery ? (slide.photoOffset ?? 0) + 1 : 0;
    const used = new Set(slides.filter((x) => x.id !== slide.id && x.credit).map((x) => x.credit!.link));
    setBusy('ai');
    say(`Finding a photo for “${q}”…`);
    try {
      const sz = find(SIZES, look.sizeId);
      const got = await fetchPhotoFor(photoSettings, q, orientationFor(sz.w, sz.h), used, offset);
      if (!got) {
        say(`No photos found for “${q}”. Try other words.`, true);
      } else {
        setProject((p) => ({
          ...p,
          slides: p.slides.map((x) => (x.id === slide.id ? { ...x, img: got.img, credit: got.credit, photoQuery: q, photoOffset: offset } : x)),
        }));
        say(`New photo on slide ${cur + 1}.`);
      }
    } catch (e) {
      say(e instanceof PhotoError ? e.message : 'The photo could not be added.', true);
    } finally {
      setBusy('');
    }
  };

  // ---- Slides ----
  const move = (d: -1 | 1) => {
    const j = cur + d;
    if (j < 0 || j >= n) return;
    const a = slides.slice();
    [a[cur], a[j]] = [a[j], a[cur]];
    setSlides(a, j);
  };
  const addSlide = () => {
    const a = slides.slice();
    a.splice(cur + 1, 0, makeSlide('content', 'New', 'New headline', 'Supporting text'));
    setSlides(a, cur + 1);
  };
  const duplicate = () => {
    const a = slides.slice();
    a.splice(cur + 1, 0, { ...s0, id: newId() });
    setSlides(a, cur + 1);
    say(`Slide ${cur + 1} duplicated.`);
  };
  const remove = () => {
    if (n <= 1) return;
    const a = slides.slice();
    a.splice(cur, 1);
    setSlides(a, Math.max(0, cur - 1));
    say('Slide deleted.');
  };
  const onPhoto = async (f: File | undefined) => {
    if (!f) return;
    try {
      updSlide({ img: await readImageFile(f), credit: undefined });
      say(`Photo added to slide ${cur + 1}.`);
    } catch (e) {
      say((e as Error).message, true);
    }
  };
  const photoAll = async (f: File | undefined) => {
    if (!f) return;
    try {
      const img = await readImageFile(f);
      setSlides(slides.map((s) => ({ ...s, img, imgMode: 'background', credit: undefined })));
      say('Photo added behind every slide.');
    } catch (e) {
      say((e as Error).message, true);
    }
  };

  // ---- Export ----
  const runExport = async (label: string, job: () => Promise<void>) => {
    if (!rl || busy) return;
    setBusy('export');
    setProgress(0);
    try {
      await job();
      say(`${label} downloaded.`);
    } catch {
      say('Your browser blocked the download. Try again, or allow downloads for this page.', true);
    } finally {
      setBusy('');
      setProgress(null);
    }
  };
  const step = (label: string) => (i: number) => {
    setProgress(i / n);
    say(`${label}: slide ${i + 1} of ${n}…`);
  };
  const dlCurrent = () => runExport(`Slide ${cur + 1}`, () => exportPng(rl!, slides, cur, base));
  const dlZip = () => runExport('All slides (ZIP)', () => exportZip(rl!, slides, base, caption, step('Preparing images')));
  const dlPdf = () => runExport('PDF for LinkedIn', () => exportPdf(rl!, slides, base, step('Building PDF')));
  const dlVideo = () =>
    runExport('Video', () => {
      say('Recording video. Keep this tab open until it finishes…');
      return exportVideo(rl!, slides, base, { seconds: videoSecs, transition }, setProgress);
    });

  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      say('Caption copied.');
    } catch {
      say('Copy was blocked here. Select the caption text and copy it by hand.', true);
    }
  };

  const shuffleLook = () => {
    const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
    const decos: Decoration[] = ['none', 'dots', 'frame', 'corner'];
    setLook({ themeId: pick(THEMES).id, fontId: pick(FONTS).id, decoration: pick(decos), align: pick(['left', 'center'] as const) });
    say('New look applied. Shuffle again or fine-tune it below.');
  };

  const startOver = () => {
    if (!confirm('Start a new carousel? Your current slides will be replaced.')) return;
    setProject(freshProject(brand.handle));
    setSel(0);
    say('New carousel started.');
  };

  const q = photoQuery.trim() || s0?.title || content.topic || 'workspace';
  const enc = encodeURIComponent(q);
  const themeName = look.themeId === 'brand' ? 'Brand' : find(THEMES, look.themeId).name;
  const busyNow = busy !== '';

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>Carousel Generator</h1>
          <p className="lede">
            Type one prompt and get a finished carousel: every slide written, styled and filled with free stock photos. Then
            download PNGs, a LinkedIn PDF or a video.
          </p>
        </div>
        <div className="row">
          <button type="button" className="btn ghost" onClick={() => setBrandOpen(true)}>Brand kit</button>
          <button type="button" className="btn ghost" onClick={() => setSettingsOpen(true)}>Settings</button>
          <button type="button" className="btn ghost" onClick={startOver}>New carousel</button>
          <button type="button" className="btn" onClick={dlZip} disabled={busyNow || !rl}>Download all slides</button>
        </div>
      </header>

      <p role="status" aria-live="polite" className={`status${status.error ? ' error' : ''}`}>{status.text}</p>

      <div className="layout">
        <div className="col-left">
          {/* 1. Content */}
          <section className="card" aria-labelledby="h-content">
            <h2 id="h-content">1. Content</h2>
            <div className="tabs" role="tablist" aria-label="How to make the slides">
              <button type="button" role="tab" className="tab" aria-selected={mode === 'ai'} onClick={() => setMode('ai')}>From a prompt</button>
              <button type="button" role="tab" className="tab" aria-selected={mode === 'points'} onClick={() => setMode('points')}>From my points</button>
            </div>

            {mode === 'ai' ? (
              <>
                <div className="stack">
                  <label htmlFor="prompt" className="label">Describe your carousel</label>
                  <textarea
                    id="prompt"
                    className="field"
                    rows={7}
                    aria-describedby="prompt-hint"
                    value={content.prompt}
                    placeholder={'e.g. 7 slides for Instagram on how to negotiate a higher salary, for women returning to work. Warm, encouraging tone. Calm beige colors, elegant serif headlines, a photo on every slide. End with “Follow for weekly career tips”.'}
                    onChange={(e) => setContent({ prompt: e.target.value })}
                  />
                  <p id="prompt-hint" className="hint">
                    Say what it is about and anything you want: number of slides, language, tone, colors, fonts, size, photos and the
                    last-slide message. AI writes every slide, picks the look and adds free stock photos with no watermark.
                  </p>
                </div>
                <div className="checks">
                  <Check label="Add stock photos" checked={content.autoPhotos} onChange={(v) => setContent({ autoPhotos: v })} />
                  <Check label="Let AI pick colors, fonts and size" checked={content.autoLook} onChange={(v) => setContent({ autoLook: v })} />
                </div>
                <details>
                  <summary className="label" style={{ cursor: 'pointer', minHeight: 32 }}>More options (optional)</summary>
                  <div className="stack" style={{ gap: 14, marginTop: 10 }}>
                    <div className="split">
                      <div className="stack">
                        <label htmlFor="count" className="label">Slides</label>
                        <select id="count" className="field" value={content.slideCount} onChange={(e) => setContent({ slideCount: +e.target.value })}>
                          <option value={0}>{AUTO}</option>
                          {Array.from({ length: 13 }, (_, k) => k + 3).map((k) => <option key={k} value={k}>{k}</option>)}
                        </select>
                      </div>
                      <div className="stack">
                        <label htmlFor="tone" className="label">Tone</label>
                        <select id="tone" className="field" value={content.tone} onChange={(e) => setContent({ tone: e.target.value })}>
                          {TONES.map((t) => <option key={t}>{t}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="stack">
                      <label htmlFor="lang" className="label">Language</label>
                      <select id="lang" className="field" value={content.language} onChange={(e) => setContent({ language: e.target.value })}>
                        {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
                      </select>
                    </div>
                    <div className="stack">
                      <label htmlFor="cta-ai" className="label">Last-slide call to action</label>
                      <input id="cta-ai" className="field" value={content.cta} placeholder="Leave empty to let AI write it" onChange={(e) => setContent({ cta: e.target.value })} />
                    </div>
                  </div>
                </details>
                <div className="row">
                  {busy === 'ai' ? (
                    <button type="button" className="btn ghost" onClick={() => abortRef.current?.abort()}>Cancel</button>
                  ) : (
                    <button type="button" className="btn" onClick={generateAI} disabled={busyNow}>Create carousel</button>
                  )}
                  <span className="hint">
                    {!apiKey
                      ? 'Needs your Anthropic API key (Settings).'
                      : content.autoPhotos && !photosReady
                        ? 'Add a free Pexels or Pixabay key in Settings for photos.'
                        : 'Replaces the current slides.'}
                  </span>
                </div>
                {busy === 'ai' && progress !== null && (
                  <div className="progress" role="progressbar" aria-label="Adding photos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                    <span style={{ width: `${Math.round(progress * 100)}%` }} />
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="stack">
                  <label htmlFor="topic" className="label">Topic</label>
                  <input id="topic" className="field" value={content.topic} onChange={(e) => setContent({ topic: e.target.value })} />
                </div>
                <div className="stack">
                  <label htmlFor="tpl" className="label">Format</label>
                  <select id="tpl" className="field" value={content.template} onChange={(e) => setContent({ template: e.target.value })}>
                    {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                </div>
                <div className="stack">
                  <label htmlFor="points" className="label">Key points, one per line</label>
                  <textarea id="points" className="field" rows={7} aria-describedby="points-hint" value={content.points} onChange={(e) => setContent({ points: e.target.value })} />
                  <p id="points-hint" className="hint">Each line becomes a slide. Add a colon to split a headline from its detail, like “Headline: supporting line”.</p>
                </div>
                <div className="stack">
                  <label htmlFor="cta" className="label">Last-slide call to action</label>
                  <input id="cta" className="field" value={content.cta} onChange={(e) => setContent({ cta: e.target.value })} />
                </div>
                <div className="row">
                  <button type="button" className="btn" onClick={generateFromPoints} disabled={busyNow}>Generate slides</button>
                  <button type="button" className="btn ghost" onClick={addMissingPhotos} disabled={busyNow}>Add photos</button>
                </div>
              </>
            )}
          </section>

          {/* 2. Look */}
          <section className="card" aria-labelledby="h-look">
            <div className="card-head">
              <h2 id="h-look">2. Look</h2>
              <button type="button" className="btn ghost small" onClick={shuffleLook}>Shuffle look</button>
            </div>
            <div role="group" aria-labelledby="lbl-theme" className="stack" style={{ gap: 8 }}>
              <span id="lbl-theme" className="label">Color theme: {themeName}</span>
              <div className="swatches">
                <button
                  type="button"
                  className="swatch"
                  aria-label="Brand theme, from your brand kit"
                  aria-pressed={look.themeId === 'brand'}
                  onClick={() => setLook({ themeId: 'brand' })}
                  style={{ background: brand.bg, border: look.themeId === 'brand' ? '3px solid #2563EB' : '1px solid #8C8A84' }}
                >
                  <span className="tag" aria-hidden="true">Brand</span>
                  <span className="dot" aria-hidden="true" style={{ background: brand.accent }} />
                </button>
                {THEMES.map((t) => {
                  const on = t.id === look.themeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className="swatch"
                      aria-label={`${t.name} theme`}
                      aria-pressed={on}
                      onClick={() => setLook({ themeId: t.id })}
                      style={{ background: t.bg, border: on ? '3px solid #2563EB' : '1px solid #8C8A84' }}
                    >
                      <span className="dot" aria-hidden="true" style={{ background: t.accent }} />
                    </button>
                  );
                })}
              </div>
            </div>
            <div role="group" aria-labelledby="lbl-size" className="stack" style={{ gap: 8 }}>
              <span id="lbl-size" className="label">Size</span>
              <div className="row tight">
                {SIZES.map((z) => (
                  <button key={z.id} type="button" className={`btn ghost${z.id === look.sizeId ? ' on' : ''}`} aria-pressed={z.id === look.sizeId} onClick={() => setLook({ sizeId: z.id })}>
                    {z.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="stack">
              <label htmlFor="font" className="label">Font pairing</label>
              <select id="font" className="field" value={look.fontId} onChange={(e) => setLook({ fontId: e.target.value })}>
                <option value="brand">Brand: {brand.headFont} + {brand.bodyFont}</option>
                {FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </div>
            <div className="split">
              <div role="group" aria-labelledby="lbl-align" className="stack">
                <span id="lbl-align" className="label">Text alignment</span>
                <div className="row tight">
                  {(['left', 'center'] as const).map((a) => (
                    <button key={a} type="button" className={`btn ghost${look.align === a ? ' on' : ''}`} aria-pressed={look.align === a} onClick={() => setLook({ align: a })}>
                      {a === 'left' ? 'Left' : 'Center'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="stack">
                <label htmlFor="deco" className="label">Decoration</label>
                <select id="deco" className="field" value={look.decoration} onChange={(e) => setLook({ decoration: e.target.value as Decoration })}>
                  <option value="none">None</option>
                  <option value="dots">Dot grid</option>
                  <option value="frame">Frame</option>
                  <option value="corner">Corner shapes</option>
                </select>
              </div>
            </div>
            <div className="stack">
              <label htmlFor="scale" className="label">Text size: {Math.round(look.textScale * 100)}%</label>
              <input id="scale" type="range" min={80} max={120} step={5} value={Math.round(look.textScale * 100)} onChange={(e) => setLook({ textScale: +e.target.value / 100 })} />
            </div>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label" style={{ marginBottom: 6 }}>Show on slides</legend>
              <div className="checks">
                <Check label="Slide numbers" checked={look.showNumbers} onChange={(v) => setLook({ showNumbers: v })} />
                <Check label="“Swipe →” hint" checked={look.showSwipe} onChange={(v) => setLook({ showSwipe: v })} />
                <Check label="Handle and logo" checked={look.showHandle} onChange={(v) => setLook({ showHandle: v })} />
                <Check label="Progress bar" checked={look.showProgress} onChange={(v) => setLook({ showProgress: v })} />
              </div>
            </fieldset>
          </section>

          {/* 3. Edit slide */}
          {s0 && (
            <section className="card" aria-labelledby="h-edit">
              <h2 id="h-edit">3. Fine-tune slide {cur + 1} of {n} (optional)</h2>
              <div className="split">
                <div className="stack">
                  <label htmlFor="s-kind" className="label">Slide type</label>
                  <select id="s-kind" className="field" value={s0.kind} onChange={(e) => updSlide({ kind: e.target.value as SlideKind })}>
                    <option value="cover">Cover (hook)</option>
                    <option value="content">Content</option>
                    <option value="quote">Quote</option>
                    <option value="cta">Call to action</option>
                  </select>
                </div>
                <div className="stack">
                  <label htmlFor="s-kicker" className="label">Small label</label>
                  <input id="s-kicker" className="field" value={s0.kicker} onChange={(e) => updSlide({ kicker: e.target.value })} />
                </div>
              </div>
              <div className="stack">
                <label htmlFor="s-title" className="label">Headline</label>
                <textarea id="s-title" className="field" rows={2} value={s0.title} onChange={(e) => updSlide({ title: e.target.value })} />
              </div>
              <div className="stack">
                <label htmlFor="s-body" className="label">Supporting text</label>
                <textarea id="s-body" className="field" rows={3} value={s0.body} onChange={(e) => updSlide({ body: e.target.value })} />
              </div>
              <div className="stack">
                <label htmlFor="s-search" className="label">Stock photo</label>
                <div className="row tight">
                  <input
                    key={s0.id}
                    id="s-search"
                    ref={searchRef}
                    className="field"
                    style={{ flex: '1 1 180px', width: 'auto' }}
                    defaultValue={s0.photoQuery ?? ''}
                    placeholder={s0.title}
                    onKeyDown={(e) => { if (e.key === 'Enter') anotherPhoto(e.currentTarget.value); }}
                  />
                  <button type="button" className="btn ghost" onClick={() => anotherPhoto(searchRef.current?.value ?? '')} disabled={busyNow}>
                    {s0.img ? 'Try another photo' : 'Find photo'}
                  </button>
                </div>
                {s0.img && s0.credit && (
                  <p className="hint">
                    Photo by <a href={s0.credit.link} target="_blank" rel="noopener noreferrer">{s0.credit.name}</a> on {s0.credit.source}
                  </p>
                )}
                <label htmlFor="s-photo" className="hint" style={{ marginTop: 6 }}>Or upload your own photo:</label>
                <input id="s-photo" className="field" type="file" accept="image/*" onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ''; }} />
                {s0.img && (
                  <div className="row tight">
                    <span className="label" id="lbl-place">Placement</span>
                    <button type="button" className={`btn ghost small${s0.imgMode === 'background' ? ' on' : ''}`} aria-pressed={s0.imgMode === 'background'} onClick={() => updSlide({ imgMode: 'background' })}>Full background</button>
                    <button type="button" className={`btn ghost small${s0.imgMode === 'top' ? ' on' : ''}`} aria-pressed={s0.imgMode === 'top'} onClick={() => updSlide({ imgMode: 'top' })}>Above the text</button>
                    <button type="button" className="btn ghost small" onClick={() => { updSlide({ img: '' }); say('Photo removed.'); }}>Remove photo</button>
                  </div>
                )}
                <label className="hint" htmlFor="all-photo" style={{ marginTop: 6 }}>Or use one photo behind every slide:</label>
                <input id="all-photo" className="field" type="file" accept="image/*" onChange={(e) => { photoAll(e.target.files?.[0]); e.target.value = ''; }} />
              </div>
              <div className="row tight">
                <button type="button" className="btn ghost" onClick={() => move(-1)} disabled={cur === 0}>Move earlier</button>
                <button type="button" className="btn ghost" onClick={() => move(1)} disabled={cur === n - 1}>Move later</button>
                <button type="button" className="btn ghost" onClick={addSlide}>Add slide after</button>
                <button type="button" className="btn ghost" onClick={duplicate}>Duplicate</button>
                <button type="button" className="btn ghost" onClick={remove} disabled={n <= 1}>Delete slide</button>
              </div>
            </section>
          )}
        </div>

        <div className="col-right">
          {/* Preview */}
          <section className="card" aria-labelledby="h-preview">
            <div className="card-head">
              <h2 id="h-preview">Preview</h2>
              <div className="row tight">
                <span className="hint">{size.label}, exports at {size.w}×{size.h} · select a slide to fine-tune it</span>
                {slides.some((x) => !x.img) && (
                  <button type="button" className="btn ghost small" onClick={addMissingPhotos} disabled={busyNow}>Add photos to empty slides</button>
                )}
              </div>
            </div>
            {rl && s0 && (
              <>
                <div className="big-preview">
                  <div style={{ width: '100%', maxWidth: Math.round((rl.W / rl.H) * 560) }}>
                    <SlideCanvas rl={rl} slides={slides} i={cur} width={Math.round((rl.W / rl.H) * 560)} />
                  </div>
                </div>
                <div className="row" style={{ justifyContent: 'center' }}>
                  <button type="button" className="btn ghost small" onClick={() => setSel(Math.max(0, cur - 1))} disabled={cur === 0}>← Previous</button>
                  <span className="hint">Slide {cur + 1} of {n}</span>
                  <button type="button" className="btn ghost small" onClick={() => setSel(Math.min(n - 1, cur + 1))} disabled={cur === n - 1}>Next →</button>
                </div>
                <div className="strip">
                  <div className="strip-inner">
                    {slides.map((s, i) => (
                      <button
                        key={s.id}
                        type="button"
                        className="slidebtn"
                        aria-label={`Slide ${i + 1} of ${n}: ${s.title}. Select to edit.`}
                        aria-pressed={i === cur}
                        onClick={() => setSel(i)}
                        style={{ outline: i === cur ? '3px solid #2563EB' : '3px solid transparent' }}
                      >
                        <SlideCanvas rl={rl} slides={slides} i={i} width={Math.min(240, Math.round((rl.W / rl.H) * 190))} />
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Export */}
          <section className="card" aria-labelledby="h-export">
            <h2 id="h-export">Download</h2>
            <div className="row">
              <button type="button" className="btn" onClick={dlZip} disabled={busyNow || !rl}>All slides (PNG, ZIP)</button>
              <button type="button" className="btn ghost" onClick={dlCurrent} disabled={busyNow || !rl}>This slide (PNG)</button>
              <button type="button" className="btn ghost" onClick={dlPdf} disabled={busyNow || !rl}>PDF for LinkedIn</button>
            </div>
            <p className="hint">Instagram: upload the PNGs in order as one post. LinkedIn: add the PDF as a document and it shows as a swipeable carousel.</p>
            {videoSupported() && (
              <div className="stack" style={{ gap: 10 }}>
                <span className="label">Video for Reels, TikTok or Stories</span>
                <div className="split">
                  <div className="stack">
                    <label htmlFor="v-secs" className="hint">Seconds per slide: {videoSecs}</label>
                    <input id="v-secs" type="range" min={1} max={8} value={videoSecs} onChange={(e) => setVideoSecs(+e.target.value)} />
                  </div>
                  <div className="stack">
                    <label htmlFor="v-trans" className="hint">Transition</label>
                    <select id="v-trans" className="field" value={transition} onChange={(e) => setTransition(e.target.value as Transition)}>
                      <option value="slide">Slide</option>
                      <option value="fade">Fade</option>
                      <option value="zoom">Zoom</option>
                    </select>
                  </div>
                </div>
                <div className="row">
                  <button type="button" className="btn ghost" onClick={dlVideo} disabled={busyNow || !rl}>Record video</button>
                  <span className="hint">About {Math.round(n * videoSecs + (n - 1) * 0.6)} seconds long. Records in real time.</span>
                </div>
              </div>
            )}
            {progress !== null && (
              <div className="progress" role="progressbar" aria-label="Download progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                <span style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            )}
          </section>

          {/* Photos */}
          <section className="card" aria-labelledby="h-photos">
            <h2 id="h-photos">Find free stock photos</h2>
            <p className="hint" style={{ fontSize: 14, maxWidth: 640 }}>
              These libraries are free to use, with no watermarks and no sign-up needed to download. On Pixabay, skip the sponsored
              results at the top, which come from paid sites.
            </p>
            <div className="stack" style={{ maxWidth: 520 }}>
              <label htmlFor="pq" className="label">Search for</label>
              <input id="pq" className="field" value={photoQuery} placeholder={q} onChange={(e) => setPhotoQuery(e.target.value)} />
            </div>
            <div className="row">
              <a className="btn ghost" href={`https://unsplash.com/s/photos/${encodeURIComponent(q.replace(/\s+/g, '-'))}`} target="_blank" rel="noopener noreferrer">Search Unsplash</a>
              <a className="btn ghost" href={`https://www.pexels.com/search/${enc}/`} target="_blank" rel="noopener noreferrer">Search Pexels</a>
              <a className="btn ghost" href={`https://pixabay.com/images/search/${enc}/`} target="_blank" rel="noopener noreferrer">Search Pixabay</a>
            </div>
          </section>

          {/* Caption */}
          <section className="card" aria-labelledby="h-caption">
            <div className="card-head" style={{ alignItems: 'center' }}>
              <h2 id="h-caption">Caption</h2>
              <div className="row tight">
                {project.caption !== null && (
                  <button type="button" className="btn ghost small" onClick={() => setProject((p) => ({ ...p, caption: null }))}>Rebuild from slides</button>
                )}
                <button type="button" className="btn ghost small" onClick={copyCaption}>Copy caption</button>
              </div>
            </div>
            <label htmlFor="caption" className="label">
              {project.caption === null ? 'Built from your slides. Edit it here or after pasting.' : 'Your caption. Edit it freely.'}
            </label>
            <textarea id="caption" className="field" rows={9} value={caption} onChange={(e) => setProject((p) => ({ ...p, caption: e.target.value }))} />
          </section>
        </div>
      </div>

      <BrandKitDialog
        open={brandOpen}
        brand={brand}
        onClose={() => setBrandOpen(false)}
        onSave={(b) => {
          const ok = saveBrand(b);
          setBrand(b);
          setBrandOpen(false);
          say(ok ? 'Brand kit saved. Pick the Brand theme or Brand fonts to use it.' : 'Brand kit applied, but this browser could not save it. Try a smaller logo.', !ok);
        }}
      />
      <SettingsDialog
        open={settingsOpen}
        apiKey={apiKey}
        remembered={apiKeyRemembered()}
        photos={photoSettings}
        onClose={() => setSettingsOpen(false)}
        onSave={(k, remember, ps) => {
          saveApiKey(k, remember);
          savePhotoSettings(ps);
          setApiKey(k);
          setPhotoSettings(ps);
          setSettingsOpen(false);
          say(k || photoKey(ps) ? 'Settings saved.' : 'Keys removed.');
        }}
      />
    </div>
  );
}
