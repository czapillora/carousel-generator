import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FONT_FAMILIES } from './data';
import { readImageFile } from './export';
import { drawSlide, loadImg, type ResolvedLook } from './render';
import { PROVIDERS } from './photos';
import type { BrandKit, PhotoProvider, PhotoSettings, Slide } from './types';

/** Draws one slide at full resolution and lets CSS scale it down. */
export function SlideCanvas({ rl, slides, i, width }: { rl: ResolvedLook; slides: Slide[]; i: number; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = slides[i];
  const n = slides.length;
  useEffect(() => {
    let live = true;
    const cv = ref.current;
    if (!cv) return;
    const run = async () => {
      let img: HTMLImageElement | null = null;
      if (s.img) {
        try {
          img = await loadImg(s.img);
        } catch {
          img = null;
        }
      }
      if (!live) return;
      cv.width = rl.W;
      cv.height = rl.H;
      drawSlide(cv.getContext('2d')!, rl, s, i, n, img);
    };
    const t = setTimeout(run, 60);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [rl, s, i, n]);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ width, height: Math.round((width * rl.H) / rl.W) }}
    />
  );
}

export function Dialog({ open, onClose, labelledBy, children }: { open: boolean; onClose: () => void; labelledBy: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={labelledBy} onClose={onClose}>
      {open && <div className="dialog-body">{children}</div>}
    </dialog>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

type BrandProps = { open: boolean; brand: BrandKit; onClose: () => void; onSave: (b: BrandKit) => void };

export function BrandKitDialog(props: BrandProps) {
  return (
    <Dialog open={props.open} onClose={props.onClose} labelledBy="brand-title">
      <BrandKitForm {...props} />
    </Dialog>
  );
}

function BrandKitForm({ brand, onClose, onSave }: BrandProps) {
  const [draft, setDraft] = useState(brand);
  const [err, setErr] = useState('');
  const set = <K extends keyof BrandKit>(k: K, v: BrandKit[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const colors: [keyof BrandKit, string][] = [
    ['bg', 'Background'],
    ['fg', 'Headline'],
    ['accent', 'Accent'],
    ['muted', 'Body text'],
  ];
  return (
    <>
      <h2 id="brand-title">Brand kit</h2>
      <p className="hint">Saved in this browser and used every time you pick the Brand theme or Brand fonts.</p>
      <div className="split">
        <div className="stack">
          <label className="label" htmlFor="b-name">Brand or creator name</label>
          <input id="b-name" className="field" value={draft.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div className="stack">
          <label className="label" htmlFor="b-handle">Handle</label>
          <input id="b-handle" className="field" value={draft.handle} onChange={(e) => set('handle', e.target.value)} />
        </div>
      </div>
      <div className="stack">
        <label className="label" htmlFor="b-logo">Logo or profile photo</label>
        <div className="row">
          {draft.logo && <img className="logo-preview" src={draft.logo} alt="Current logo" />}
          <input
            id="b-logo"
            className="field"
            style={{ flex: 1 }}
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                set('logo', await readImageFile(f, 320, 'image/png'));
              } catch (x) {
                setErr((x as Error).message);
              }
              e.target.value = '';
            }}
          />
          {draft.logo && (
            <button type="button" className="btn ghost small" onClick={() => set('logo', '')}>Remove</button>
          )}
        </div>
        <p className="hint">Shown in a circle next to your handle on every slide.</p>
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 8 }}>Brand colors</legend>
        <div className="color-grid">
          {colors.map(([k, label]) => (
            <div className="stack" key={k}>
              <label className="hint" htmlFor={`b-${k}`}>{label}</label>
              <input id={`b-${k}`} className="field" type="color" value={draft[k] as string} onChange={(e) => set(k, e.target.value)} />
            </div>
          ))}
        </div>
      </fieldset>
      <div className="split">
        <div className="stack">
          <label className="label" htmlFor="b-head">Headline font</label>
          <select id="b-head" className="field" value={draft.headFont} onChange={(e) => set('headFont', e.target.value)}>
            {FONT_FAMILIES.map((f) => <option key={f}>{f}</option>)}
          </select>
        </div>
        <div className="stack">
          <label className="label" htmlFor="b-body">Body font</label>
          <select id="b-body" className="field" value={draft.bodyFont} onChange={(e) => set('bodyFont', e.target.value)}>
            {FONT_FAMILIES.map((f) => <option key={f}>{f}</option>)}
          </select>
        </div>
      </div>
      {err && <p className="status error" role="alert">{err}</p>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn" onClick={() => onSave(draft)}>Save brand kit</button>
      </div>
    </>
  );
}

type SettingsProps = {
  open: boolean;
  apiKey: string;
  remembered: boolean;
  photos: PhotoSettings;
  onClose: () => void;
  onSave: (key: string, remember: boolean, photos: PhotoSettings) => void;
};

export function SettingsDialog(props: SettingsProps) {
  return (
    <Dialog open={props.open} onClose={props.onClose} labelledBy="settings-title">
      <SettingsForm {...props} />
    </Dialog>
  );
}

function SettingsForm({ apiKey, remembered, photos, onClose, onSave }: SettingsProps) {
  const [key, setKey] = useState(apiKey);
  const [remember, setRemember] = useState(remembered);
  const [ps, setPs] = useState(photos);
  return (
    <>
      <h2 id="settings-title">Settings</h2>
      <h3 style={{ fontSize: 16 }}>AI writing (Claude)</h3>
      <p className="hint">
        AI writing uses Claude through your own Anthropic API key. The key goes straight from this browser to Anthropic and nowhere
        else. Create one at{' '}
        <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer">console.anthropic.com</a>.
        Each carousel costs a few cents.
      </p>
      <div className="stack">
        <label className="label" htmlFor="api-key">Anthropic API key</label>
        <input id="api-key" className="field" type="password" autoComplete="off" value={key} placeholder="sk-ant-…" onChange={(e) => setKey(e.target.value.trim())} />
      </div>
      <Check label="Remember on this device" checked={remember} onChange={setRemember} />
      <p className="hint">Unticked, the key is forgotten when you close this tab. Only remember it on a computer you alone use.</p>

      <h3 style={{ fontSize: 16, marginTop: 8 }}>Stock photos</h3>
      <p className="hint">
        Photos come from a free library with no watermarks. Each needs a free key, made in a minute after signing up:{' '}
        <a href={PROVIDERS.pexels.keyUrl} target="_blank" rel="noopener noreferrer">Pexels key</a> or{' '}
        <a href={PROVIDERS.pixabay.keyUrl} target="_blank" rel="noopener noreferrer">Pixabay key</a> (shown on that page once you are
        logged in). Photo keys are kept on this device.
      </p>
      <div className="stack">
        <label className="label" htmlFor="ph-provider">Photo library</label>
        <select id="ph-provider" className="field" value={ps.provider} onChange={(e) => setPs({ ...ps, provider: e.target.value as PhotoProvider })}>
          <option value="pexels">Pexels</option>
          <option value="pixabay">Pixabay</option>
        </select>
      </div>
      <div className="split">
        <div className="stack">
          <label className="label" htmlFor="ph-pexels">Pexels API key</label>
          <input id="ph-pexels" className="field" type="password" autoComplete="off" value={ps.pexelsKey} onChange={(e) => setPs({ ...ps, pexelsKey: e.target.value.trim() })} />
        </div>
        <div className="stack">
          <label className="label" htmlFor="ph-pixabay">Pixabay API key</label>
          <input id="ph-pixabay" className="field" type="password" autoComplete="off" value={ps.pixabayKey} onChange={(e) => setPs({ ...ps, pixabayKey: e.target.value.trim() })} />
        </div>
      </div>

      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button type="button" className="btn ghost" onClick={() => onSave('', false, { provider: ps.provider, pexelsKey: '', pixabayKey: '' })} disabled={!apiKey && !photos.pexelsKey && !photos.pixabayKey}>Forget all keys</button>
        <div className="row">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn" onClick={() => onSave(key, remember, ps)}>Save</button>
        </div>
      </div>
    </>
  );
}
