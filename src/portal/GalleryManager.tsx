import {ventureRoute} from '../domain/ventureRoutes.ts';
import {useMarketingText} from './useMarketingText.ts';
import {TranslationEditor} from '../components/TranslationEditor.tsx';
import {galleryTranslationSource} from '../domain/contentTranslations.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, HttpError } from './api.ts';
import type { Session } from './api.ts';
import { GALLERY_CATEGORIES, GALLERY_MIME_TYPES, MAX_GALLERY_IMAGE_BYTES, MAX_GALLERY_PHOTOS, gallerySlots } from '../domain/gallery.ts';
import type { Gallery, GalleryMedia } from '../domain/gallery.ts';
import { notifyGalleryChanged } from '../services/galleryUpdates.ts';
import '../venture-gallery.css';

type Upload = { id: string; file: File; preview: string; error: string; done: boolean };
type Request = { ventureId: string; operationId: string; expectedRevision: number; action: string; data: unknown };
type Pending = { body: Request; uploadId?: string };
const ventureName = (id: string) => id === 'grove' ? 'River Oaks Phase-II' : id === 'palm-springs' ? 'Palm Springs' : 'Radiant Meadows';
function fileError(file: File) {
  if (file.size > MAX_GALLERY_IMAGE_BYTES) return 'Image exceeds 8 MB. Choose a smaller file.';
  if (!file.size || !(GALLERY_MIME_TYPES as readonly string[]).includes(file.type)) return 'Choose a JPEG, PNG or WebP image.';
  return '';
}
async function encoded(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('File could not be read. Choose it again.'));
    reader.readAsDataURL(file);
  });
}
export function GalleryManager({ session, onRevoked }: { session: Session; onRevoked: () => void }) {
  const t=useMarketingText();
  const [assignments, setAssignments] = useState<{ventureId:string}[]>([]), [venture, setVenture] = useState('');
  const [gallery, setGallery] = useState<Gallery | null>(null), [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState(''), [recover, setRecover] = useState(false), [denied, setDenied] = useState(false), [loading, setLoading] = useState(true);
  const current = useRef<Gallery | null>(null), pending = useRef<Pending | null>(null), lock = useRef(false), generation = useRef(0), query = useRef(0), alive = useRef(true), urls = useRef(new Set<string>()), chooser = useRef<HTMLInputElement>(null);
  const preference = 'land-power-gallery-venture:' + session.id;
  const canChange = session.modules.includes('campaigns') && !denied && (session.role === 'admin' || !!session.permissions?.includes('campaigns:change'));
  useEffect(() => { alive.current = true; const previews = urls.current, scopeCounter = generation; return () => { alive.current = false; scopeCounter.current++; previews.forEach(URL.revokeObjectURL); }; }, []);
  const failure = useCallback((e: unknown) => {
    if (!alive.current) return;
    if (e instanceof HttpError && [401, 403, 499].includes(e.status)) {
      generation.current++; current.current = null; pending.current = null;
      setGallery(null); setUploads([]); setRecover(false); setDenied(true);
      if (e.status === 401 || e.status === 499) onRevoked();
    }
    setError((e as Error).message);
  }, [onRevoked]);
  const load = useCallback(async (scope = generation.current) => {
    if (!venture) return null;
    const request = ++query.current;
    const data = await api<Gallery>('/gallery/' + venture + '?manage=1');
    if (!alive.current || scope !== generation.current || request !== query.current || data.ventureId !== venture) return null;
    current.current = data; setGallery(data); return data;
  }, [venture]);
  const refresh = useCallback(async () => {
    const scope = generation.current;
    setLoading(true);
    try { if (await load(scope)) setError(''); }
    catch (e) { if (alive.current && scope === generation.current) failure(e); }
    finally { if (alive.current && scope === generation.current) setLoading(false); }
  }, [load, failure]);
  useEffect(() => {
    let active = true;
    void api<{ventureId:string}[]>('/gallery/assignments').then(a => {
      if (!active) return;
      let preferred = ''; try { preferred = sessionStorage.getItem(preference) ?? ''; } catch { /* Navigation preference is optional. */ }
      setAssignments(a); setVenture(a.find(v => v.ventureId === preferred)?.ventureId ?? a[0]?.ventureId ?? ''); setLoading(false);
    }).catch(e => { if (active) { failure(e); setLoading(false); } });
    return () => { active = false; };
  }, [preference, failure]);
  useEffect(() => {
    generation.current++; current.current = null; setGallery(null);
    void refresh();
    const scopeCounter = generation, queryCounter = query; return () => { scopeCounter.current++; queryCounter.current++; };
  }, [refresh]);
  const updateUpload = (id: string, patch: Partial<Upload>) => setUploads(old => old.map(row => row.id === id ? {...row, ...patch} : row));
  const execute = async (operation: Pending, scope: number) => {
    pending.current = operation; setRecover(true);
    try {
      const result = await api<{id:string;revision:number}>('/gallery-change', operation.body, session.csrf);
      if (!alive.current || generation.current !== scope) return false;
      notifyGalleryChanged(venture, result.revision);
      // An acknowledged commit still needs a canonical read before presenting current state.
      if (!await load(scope)) return false;
      pending.current = null; setRecover(false);
      if (operation.uploadId) updateUpload(operation.uploadId, { done: true, error: '' });
      return true;
    } catch (e) {
      if (!alive.current || generation.current !== scope) return false;
      const definite = e instanceof HttpError && e.status >= 400 && e.status < 500;
      if (definite) { pending.current = null; setRecover(false); }
      if (operation.uploadId) updateUpload(operation.uploadId, { error: (e as Error).message });
      failure(e);
      if (e instanceof HttpError && e.status === 409) {
        try { await load(scope); } catch (readError) { failure(readError); }
      }
      return false;
    }
  };
  const change = async (action: string, data: unknown) => {
    if (lock.current || !current.current || !canChange || pending.current) return false;
    lock.current = true; setBusy(true); setError(''); setMessage(''); const scope = generation.current;
    try {
      const ok = await execute({body: { ventureId: venture, operationId: crypto.randomUUID(), expectedRevision: current.current.revision, action, data }}, scope);
      if (ok) setMessage(action === 'remove' ? 'Photograph removed from this gallery.' : 'Photograph changes saved.');
      return ok;
    } finally { lock.current = false; if (alive.current && scope === generation.current) setBusy(false); }
  };
  const recoverSave = async () => {
    if (lock.current || !pending.current || !canChange) return;
    lock.current = true; setBusy(true); setError(''); const scope = generation.current;
    try { if (await execute(pending.current, scope)) setMessage('Previous save confirmed. The current gallery has been refreshed.'); }
    finally { lock.current = false; if (alive.current && scope === generation.current) setBusy(false); }
  };
  const choose = (files: FileList | null) => {
    if (!files) return;
    const rows = Array.from(files).map(file => {
      const preview = URL.createObjectURL(file); urls.current.add(preview);
      return { id: crypto.randomUUID(), file, preview, error: fileError(file), done: false };
    });
    uploads.filter(row => row.done).forEach(row => { URL.revokeObjectURL(row.preview); urls.current.delete(row.preview); });
    setUploads(old => [...old.filter(row => !row.done), ...rows]); setMessage('');
  };
  const uploadBatch = async () => {
    const waiting = uploads.filter(row => !row.done);
    if (lock.current || pending.current || !current.current || !canChange || !waiting.length || waiting.some(row => fileError(row.file)) || waiting.length > gallerySlots(current.current.managedCount)) return;
    lock.current = true; setBusy(true); setError(''); setMessage(''); const scope = generation.current;
    let completed = 0;
    try {
      for (const [index, row] of waiting.entries()) {
        setMessage(`Uploading ${index + 1} of ${waiting.length}…`);
        const base64 = await encoded(row.file);
        if (!alive.current || generation.current !== scope || !current.current) return;
        const ok = await execute({uploadId: row.id, body: { ventureId: venture, operationId: crypto.randomUUID(), expectedRevision: current.current.revision, action: 'upload', data: { filename: row.file.name, base64 } }}, scope);
        if (!ok) break;
        completed++;
      }
      if (alive.current && generation.current === scope) setMessage(`${completed} of ${waiting.length} photos saved as drafts.${completed < waiting.length ? ' Remaining files are kept below; review the error before retrying.' : ' Edit each photo’s details and visibility to publish.'}`);
    } catch (e) { if (alive.current && generation.current === scope) { failure(e); setMessage('Upload stopped. Your remaining selections are kept below.'); } }
    finally { lock.current = false; if (alive.current && generation.current === scope) setBusy(false); }
  };
  const waiting = uploads.filter(row => !row.done), slots = gallery ? gallerySlots(gallery.managedCount) : 0;
  const removePending = (row: Upload) => { URL.revokeObjectURL(row.preview); urls.current.delete(row.preview); setUploads(old => old.filter(item => item.id !== row.id)); };
  const chooseVenture = (id: string) => {
    if (waiting.length && !window.confirm('Discard the selected files and change venture?')) return;
    generation.current++; query.current++; current.current = null; setGallery(null); setUploads([]); urls.current.forEach(URL.revokeObjectURL); urls.current.clear();
    setError(''); setMessage(''); setVenture(id); try { sessionStorage.setItem(preference, id); } catch { /* Optional preference. */ }
  };
  return <section className="gallery-manager venture-photo-manager">
    <p className="eyebrow">{t('Marketing')}</p><h1>{t('Venture photographs')}</h1><p>{t('Manage the photographs shown on each venture page.')}</p>
    <div className="gallery-management-bar"><label>{t('Venture')}<select value={venture} disabled={busy || recover || denied} onChange={e => chooseVenture(e.target.value)}>{assignments.map(a => <option key={a.ventureId} value={a.ventureId}>{ventureName(a.ventureId)}</option>)}</select></label>
      {gallery && <div className="gallery-count"><strong>{t('{used} of {max} photos',{used:gallery.managedCount,max:MAX_GALLERY_PHOTOS})}</strong><progress aria-label="Photo capacity used" value={Math.min(gallery.managedCount, MAX_GALLERY_PHOTOS)} max={MAX_GALLERY_PHOTOS}/></div>}
      <div className="gallery-primary-actions">{ventureRoute(venture) && <a className="button secondary" href={'/'+ventureRoute(venture)+'?section=gallery'} target="_blank" rel="noreferrer">{t('View public gallery')}</a>}
        <input ref={chooser} type="file" hidden multiple accept={GALLERY_MIME_TYPES.join(',')} disabled={busy || recover || !gallery || slots === 0 || !canChange} onChange={e => { choose(e.target.files); e.target.value = ''; }}/>
        <button className="button primary" disabled={busy || recover || !gallery || slots === 0 || !canChange} onClick={() => chooser.current?.click()}>{t('Add Photos')}</button>
      </div>
    </div>
    {loading && <p role="status">Loading photographs…</p>}
    {!loading && !assignments.length && !error && <p>No venture galleries are assigned to this account.</p>}
    {gallery && <>
      {gallery.managedCount >= MAX_GALLERY_PHOTOS && <p className="gallery-capacity" role="status">{t('{used} of {max} photos',{used:gallery.managedCount,max:MAX_GALLERY_PHOTOS})}. {t('Remove a photo to add another.')}{gallery.managedCount > MAX_GALLERY_PHOTOS && ' All existing photographs are retained here. Visitors see the first 10 published photos in gallery order; filters use that same set.'}</p>}
      <p className="gallery-policy">{gallery.media.filter(m => m.state === 'published').length} {t('Published')} · {gallery.media.filter(m => m.state === 'draft').length} {t('Drafts')}. {t('Drafts count toward the limit.')} JPEG, PNG or WebP · 8 MB and 20 megapixels per image.</p>
    </>}
    {error && <p role="alert" className="portal-error">{error}</p>}
    {recover && !busy && <button className="button primary" disabled={!canChange} onClick={() => void recoverSave()}>Recover previous save</button>}
    {message && <p role="status">{message}</p>}
    {!!uploads.length && <section className="gallery-pending" aria-label="Selected photographs"><h2>Selected photographs</h2><p>Uploads start as drafts. Add a title, alternative text and choose Published when ready.</p>
      {waiting.length > slots && <p role="alert">{slots} {slots === 1 ? 'slot is' : 'slots are'} available; {waiting.length} files selected. Remove {waiting.length - slots} pending {waiting.length - slots === 1 ? 'file' : 'files'} before uploading.</p>}
      <div className="gallery-pending-grid">{uploads.map(row => <article key={row.id}><img src={row.preview} alt={'Preview of ' + row.file.name}/><strong>{row.file.name}</strong>{row.done ? <span>Saved as draft</span> : <span>Pending</span>}{row.error && <p role="alert">{row.error}</p>}<button className="text-button" disabled={busy || recover} onClick={() => removePending(row)}>{row.done ? 'Dismiss' : 'Remove selection'}</button></article>)}</div>
      <button className="button primary" disabled={busy || recover || !canChange || !waiting.length || waiting.length > slots || waiting.some(row => !!fileError(row.file))} onClick={() => void uploadBatch()}>{busy ? 'Please wait…' : 'Upload'}</button>
    </section>}
    <div className="gallery-manager-grid">{gallery?.media.map((m, i) => <GalleryEditor key={m.id + ':' + m.revision} media={m} venture={ventureName(venture)} busy={busy || recover || !canChange} onSave={change} onMove={delta => { const ids = gallery.media.map(x => x.id); [ids[i], ids[i + delta]] = [ids[i + delta], ids[i]]; void change('reorder', {ids}); }} first={i === 0} last={i === gallery.media.length - 1}/>)}</div>
    {gallery && !gallery.managedCount && <p>No photographs in this venture gallery. Add Photos to begin.</p>}
    {venture && <button className="text-button gallery-refresh" disabled={busy || recover || denied} onClick={() => void refresh()}>{t('Refresh gallery')}</button>}
  </section>;
}
function GalleryEditor({media: m, venture, busy, onSave, onMove, first, last}: {media:GalleryMedia; venture:string; busy:boolean; onSave:(action:string, data:unknown)=>Promise<boolean>; onMove:(delta:number)=>void; first:boolean; last:boolean}) {
  const t=useMarketingText();
  const [draft, setDraft] = useState({title:m.title, caption:m.caption, alt:m.alt, category:m.category, state:m.state,translations:m.translations}), [error, setError] = useState(''), [reading, setReading] = useState(false);
  const active = useRef(true); useEffect(() => { active.current = true; return () => {active.current = false;}; }, []);
  return <article className="gallery-edit-card"><img src={m.thumbnail} alt={m.alt || 'Unpublished photograph preview'} width={m.width} height={m.height} loading="lazy" decoding="async"/>
    <div className="gallery-card-caption"><strong>{m.title}</strong><button className="text-button" disabled={busy || reading} aria-label={t('Remove')+' '+m.title} onClick={() => { if (window.confirm(`Remove “${m.title}” from ${venture}’s gallery? Its stored image will remain available to existing uses.`)) void onSave('remove', {id:m.id}); }}>{t('Remove')}</button></div>
    <small className="mk-asset-state" data-state={m.state}>{t(m.state === 'published' ? 'Published' : 'Draft')}{m.cover ? ' · Cover' : ''}{m.hero ? ' · Hero' : ''}</small>
    {m.contentRestricted?<p role="status">{t('This photograph’s details require review before website editing. Its original content is preserved.')}</p>:<details><summary>{t('Edit details')}</summary><div className="gallery-editor-fields">
      {(['title','caption','alt'] as const).map(key => <label key={key}>{key === 'alt' ? 'Alternative text' : key === 'caption' ? 'Caption' : 'Title'}{key === 'caption' ? <textarea value={draft[key]} maxLength={600} disabled={busy} onChange={e => setDraft({...draft, [key]:e.target.value})}/> : <input value={draft[key]} maxLength={key === 'title' ? 120 : 300} disabled={busy} onChange={e => setDraft({...draft, [key]:e.target.value})}/>}</label>)}
      <label>{t('Category')}<select value={draft.category} disabled={busy} onChange={e => setDraft({...draft, category:e.target.value})}>{GALLERY_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
      <label>{t('Visibility')}<select value={draft.state} disabled={busy} onChange={e => setDraft({...draft, state:e.target.value as 'draft'|'published'})}><option value="draft">{t('Draft')}</option><option value="published">{t('Published')}</option></select></label>
      <TranslationEditor source={galleryTranslationSource(draft)} fields={{title:{label:'Title',english:draft.title,max:240},caption:{label:'Caption',english:draft.caption,max:1200},alt:{label:'Alternative text',english:draft.alt,max:600}}} value={draft.translations} disabled={busy} onChange={translations=>setDraft({...draft,translations})}/><button className="button primary" disabled={busy || reading} onClick={() => void onSave('edit', {id:m.id, ...draft})}>Save details &amp; visibility</button>
      <div className="gallery-edit-actions"><button className="button secondary" disabled={busy || m.state !== 'published' || m.cover} onClick={() => void onSave('cover',{id:m.id})}>{t('Use as cover')}</button><button className="button secondary" disabled={busy || m.state !== 'published' || m.hero} onClick={() => void onSave('hero',{id:m.id})}>{t('Use as hero')}</button><button disabled={busy || first} onClick={() => onMove(-1)}>{t('Move earlier')}</button><button disabled={busy || last} onClick={() => onMove(1)}>{t('Move later')}</button></div>
      <label>Replace image<input type="file" accept={GALLERY_MIME_TYPES.join(',')} disabled={busy || reading} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; const invalid = fileError(file); if (invalid) {setError(invalid); return;} setReading(true); void encoded(file).then(base64 => {if (active.current) return onSave('replace',{id:m.id, filename:file.name, base64});}).catch(e => {if (active.current) setError(e.message);}).finally(() => {if (active.current) setReading(false);}); }}/></label>
      {error && <p role="alert">{error}</p>}
    </div></details>}
  </article>;
}
