import { WorkspaceHeader } from './Operational.tsx';
import { staffIdentity } from '../domain/staffAccess.ts';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DemoState, VentureId } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { WebsiteAuthoringDto, WebsiteInput, WebsiteScope, WebsitePreviewDto, WebsiteIntent, WebsiteResult, WebsiteOutcome, WebsiteAction } from '../domain/websiteTypes.ts';
import { websiteKey, websiteIntent, websiteRole } from '../domain/websiteState.ts';
import { createRequestId } from '../domain/attempts.ts';
import { WEBSITE_ASSETS } from '../data/websiteDefaults.ts';
import { campaignsIn } from '../domain/offers.ts';
import { campaignCounts } from '../domain/marketing.ts';
import { WebsiteEditorSession, loadWebsiteAuthoring, loadWebsitePreview, loadWebsiteHistory, loadWebsiteVersion, loadWebsiteRecovery, loadWebsiteOutcome, mutateWebsite, releaseWebsiteRecovery } from '../services/mockWebsiteService.ts';
import { Denied, useDirtyGuard } from './SalesCommon.tsx';
import type { NavigationGuard } from './SalesCommon.tsx';
import { Modal } from './shared.tsx';
import { dateText, timeText } from '../utils/format.ts';
import { WebsitePresentation, WebsiteFaqs, PublicWebsiteRegion, useWebsitePublic } from './WebsitePresentation.tsx';
import './website.css';

const atTime = (at: string) => `${dateText(at)} · ${timeText(at)} IST`;
export function MarketingTabs({ website = false }: { website?: boolean }) {
  return <nav className="account-tabs" aria-label="Marketing sections"><a href="#campaigns" aria-current={!website ? 'page' : undefined}>Campaigns</a><a href="#website-content" aria-current={website ? 'page' : undefined}>Website Content</a></nav>;
}
interface Props { state: DemoState; store: DemoStore; onGuard: NavigationGuard; onCustomer: () => void; onControls: () => void }
export function WebsiteContentWorkspace(props: Props) {
  try { websiteRole(props.state); } catch { return <Denied />; }
  return <WebsiteWorkspace {...props} />;
}
function WebsiteWorkspace({ state, store, onGuard, onCustomer, onControls }: Props) {
  const [kind, setKind] = useState<'home' | 'venture'>('home'), [ventureId, setVentureId] = useState<VentureId>(state.catalog.ventures[0].id);
  const [editing, setEditing] = useState(false), [visit, setVisit] = useState(0), guard = useRef<(next?: () => void) => boolean>(() => true);
  const bind = useCallback<NavigationGuard>(g => { guard.current = g; onGuard(g); }, [onGuard]);
  const scope: WebsiteScope = kind === 'home' ? { familyId: 'home', kind, ventureId: null } : { familyId: `venture:${ventureId}`, kind, ventureId };
  const transition = (go: () => void) => { const next = () => { go(); setVisit(n => n + 1); }; if (guard.current(next)) next(); };
  return <main id="main" tabIndex={-1} className="main cms-workspace">
    <WorkspaceHeader eyebrow="Marketing workspace" title="Website Content" description="Supplementary copy in fixed templates. Save & preview, then publish." actions={<><div className="document-actions">{!store.remote&&<button className="button secondary" onClick={onControls}>Demo Controls</button>}{!store.remote&&<button className="button secondary" onClick={onCustomer}>View customer site</button>}</div></>}/>
    <MarketingTabs website />
    <div className="cms-scope"><label>Template<select value={kind} onChange={e => { const nextKind = e.target.value as typeof kind; transition(() => { setKind(nextKind); setEditing(false); }); }}><option value="home">Homepage</option><option value="venture">Venture presentation</option></select></label>{kind === 'venture' && <label>Venture<select value={ventureId} onChange={e => { const nextVenture = e.target.value as VentureId; transition(() => { setVentureId(nextVenture); setEditing(false); }); }}>{state.catalog.ventures.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}</div>
    <ContentEditor key={`${state.generation}:${state.workspace.context.epoch}:${scope.familyId}:${visit}`} state={state} store={store} scope={scope} editing={editing} onGuard={bind} onEdit={() => transition(() => setEditing(true))} onExit={() => transition(() => setEditing(false))} />
  </main>;
}
type History = Awaited<ReturnType<typeof loadWebsiteHistory>> extends WebsiteResult<infer T> ? T : never;
type VersionDetail = Awaited<ReturnType<typeof loadWebsiteVersion>> extends WebsiteResult<infer T> ? T : never;
interface EditorProps { state: DemoState; store: DemoStore; scope: WebsiteScope; editing: boolean; onGuard: NavigationGuard; onEdit: () => void; onExit: () => void }
function ContentEditor(props: EditorProps) {
  const [session, setSession] = useState<WebsiteEditorSession | null>(null), { store } = props, { familyId, kind, ventureId } = props.scope;
  // Allocate the lifetime in setup, so React StrictMode's setup/cleanup replay
  // gets a fresh session instead of reopening an invalidated private lifetime.
  useLayoutEffect(() => { const created = new WebsiteEditorSession(store, { familyId, kind, ventureId }); setSession(created); return () => created.close(); }, [store, familyId, kind, ventureId]);
  return session && !session.signal.aborted ? <ActiveContentEditor key={session.viewId} {...props} session={session} /> : <p role="status">Opening the selected content editor…</p>;
}
function ActiveContentEditor({ state, store, editing, onGuard, onEdit, onExit, session }: EditorProps & { session: WebsiteEditorSession }) {
  const scope = session.scope;
  const [model, setModel] = useState<WebsiteAuthoringDto | null>(null), [input, setInput] = useState<WebsiteInput | null>(null);
  const [preview, setPreview] = useState<WebsitePreviewDto | null>(null), [reviewValid, setReviewValid] = useState(false);
  const [history, setHistory] = useState<History>([]), [detail, setDetail] = useState<VersionDetail | null>(null);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [success, setSuccess] = useState(''), [fields, setFields] = useState<Record<string, string>>({});
  const [retained, setRetained] = useState(false), [discard, setDiscard] = useState(false);
  const [handle, setHandle] = useState<WebsiteIntent | null>(null), [known, setKnown] = useState(false), [original, setOriginal] = useState<WebsiteResult<WebsiteOutcome> | null>(null);
  const pending = useRef(false), readSequence = useRef(0), previewHeading = useRef<HTMLHeadingElement>(null);
  const dirty = editing && !!model && !!input && websiteKey(input) !== websiteKey(model.content);
  const dirtyGuard = useDirtyGuard(dirty, onGuard);
  const live = useCallback(() => { try { session.assert(store, store.getSnapshot().data, scope); return true; } catch { return false; } }, [session, store, scope]);
  const options = useCallback(() => ({ editor: session, signal: session.signal }), [session]);
  const load = useCallback(async (replaceInput = true) => {
    const sequence = ++readSequence.current; setLoading(true); setError(''); setHistory([]); setDetail(null); setPreview(null); setReviewValid(false); session.invalidateReview();
    const [a, h, r] = await Promise.all([loadWebsiteAuthoring(store, scope, options()), loadWebsiteHistory(store, scope, options()), loadWebsiteRecovery(store, scope, options())]);
    if (!live() || sequence !== readSequence.current) return;
    setLoading(false);
    if (!a.ok) { setModel(null); setError(a.message); return; }
    setModel(a.value);
    if (replaceInput) { setInput(structuredClone(a.value.content)); setRetained(false); } else setRetained(true);
    if (h.ok) setHistory(h.value); else setError(h.message);
    if (r.ok) { setHandle(r.value[0]?.intent ?? null); setOriginal(r.value[0]?.outcome ?? null); setKnown(true); }
    else { setKnown(false); setError(r.message); }
  }, [session, store, scope, options, live]);
  useEffect(() => { void load(); }, [load]);
  const publicHome = useWebsitePublic(store, state, { familyId: 'home', kind: 'home', ventureId: null });
  const publicVenture = useWebsitePublic(store, state, scope.kind === 'venture' ? scope : { familyId: `venture:${state.catalog.ventures[0].id}`, kind: 'venture', ventureId: state.catalog.ventures[0].id });
  const liveVenture = state.catalog.ventures.find(v => v.id === scope.ventureId);
  const familyLabel = scope.kind === 'home' ? 'Homepage' : `${liveVenture?.name ?? 'Venture'} presentation`;
  const currentFamily = state.websiteContent?.families?.find(f => f.familyId === scope.familyId);
  const basisChanged = !!model && (currentFamily?.revision ?? 0) !== model.basis.familyRevision;
  function change(next: WebsiteInput) { setInput(next); setReviewValid(false); session.invalidateReview(); setSuccess(''); setFields({}); }
  async function showPreview(currentModel = model) {
    if (!currentModel?.basis.draftId || currentModel.basis.draftRevision === null || !live()) return;
    setBusy(true); setError('');
    const p = await loadWebsitePreview(store, scope, currentModel.basis.draftId, currentModel.basis.draftRevision, options());
    if (!live()) return; setBusy(false);
    if (!p.ok) { setError(p.message); setReviewValid(false); return; }
    setPreview(p.value); setFields(p.value.validation); setReviewValid(true);
    requestAnimationFrame(() => { if (live()) previewHeading.current?.focus({ preventScroll: true }); });
  }
  async function execute(intent: WebsiteIntent, previewAfter = false) {
    if (pending.current || !live()) return; pending.current = true; setBusy(true); setError(''); setSuccess(''); setFields({}); setHandle(intent); setKnown(false); setOriginal(null);
    try {
    const result = await mutateWebsite(store, { ...intent, contextEpoch: store.getSnapshot().data.workspace.context.epoch }, options());
    if (!live()) return;
    if (!result.ok && ['uncertain','cancelled'].includes(result.code)) { setError(result.message); return; }
    const released = releaseWebsiteRecovery(store, intent, session);
    if (!released.ok) { setError(released.message); return; }
    setHandle(null); setKnown(true);
    if (!result.ok) { setError(result.message); setFields(result.fields ?? {}); setReviewValid(false); return; }
    setSuccess(result.value.unchanged ? 'The saved Draft is unchanged.' : intent.action === 'publish' ? 'Published. The customer site now uses this version.' : intent.action === 'discard' ? 'Saved Draft discarded. Public content is unchanged.' : 'Draft saved.');
    const a = await loadWebsiteAuthoring(store, scope, options());
    if (!live()) return;
    if (!a.ok) { setError(a.message); setModel(null); return; }
    setModel(a.value); setInput(structuredClone(a.value.content)); setRetained(false); setPreview(null); setReviewValid(false);
    const h = await loadWebsiteHistory(store, scope, options()); if (!live()) return; if (h.ok) setHistory(h.value);
    if (previewAfter && a.value.basis.draftId) await showPreview(a.value);
    } finally { pending.current = false; if (live()) setBusy(false); }
  }
  function run(action: WebsiteAction, previewAfter = false) {
    if (!model || !input || busy || handle || !known || retained || loading) return;
    if (action === 'save' && model.basis.draftId && !dirty && previewAfter) { void showPreview(); return; }
    const s = store.getSnapshot().data;
    const intent: WebsiteIntent = { operationId: createRequestId(), generation: s.generation, actorId: staffIdentity(s).id, action, scope, expected: model.basis, ...(action === 'save' ? { input } : action === 'publish' && preview ? { review: preview.review } : { confirmDiscard: true as const }) };
    void execute(websiteIntent(intent), previewAfter);
  }
  async function checkOutcome() {
    if (!handle || busy) return; setBusy(true);
    const r = await loadWebsiteOutcome(store, handle, options()); if (!live()) return; setBusy(false);
    if (!r.ok) { setKnown(false); setError(r.message); return; } setKnown(true); setOriginal(r.value); setError('');
  }
  function releaseRecovery() {
    if (!handle || !known || busy) return;
    const r = releaseWebsiteRecovery(store, handle, session); if (!r.ok) { setError(r.message); return; }
    setHandle(null); setOriginal(null); void load(false);
  }
  async function showVersion(id: string) {
    setBusy(true); const r = await loadWebsiteVersion(store, scope, id, options()); if (!live()) return; setBusy(false);
    if (r.ok) setDetail(r.value); else setError(r.message);
  }
  const fieldError = (name: string) => fields[name] && <span className="cms-error" role="status">{fields[name]}</span>;
  const disabled = busy || loading || !!handle || !known || retained;
  const canPublish = !!preview && reviewValid && !dirty && !basisChanged && !disabled && Object.keys(preview.validation).length === 0;
  return <section aria-label={`${familyLabel} content`}>
    <p className="cms-status"><strong>{model?.status ?? (loading ? 'Loading website content…' : 'Needs review')}</strong>{basisChanged && <span> · Saved content changed; reload latest before publishing.</span>}</p>
    {liveVenture && <aside className="cms-context"><strong>Current Inventory context · read-only</strong><p>{liveVenture.name} · {liveVenture.location} · {liveVenture.region}</p><p>{liveVenture.description || 'No short description configured in Inventory.'}</p><small>Inventory owns these facts. The presentation fields below add separate descriptive copy.</small></aside>}
    <p className="cms-guidance">Prices, offers and availability stay live in their existing components. Use descriptive fictional-demo copy, without approval claims, guaranteed finance, returns or real completion promises.</p>
    {loading && <p role="status">Loading saved website content…</p>}{busy && <p role="status">Working on this website action…</p>}
    {error && <div className="notice error" role="alert">{error}<div><button className="text-button" disabled={busy} onClick={() => void load(false)}>Reload latest · retain my text</button></div></div>}
    {success && <p className="notice success" role="status">{success}</p>}
    {handle && !busy && <section className="notice warning cms-recovery"><strong>{original ? 'Original website action result available' : 'Result not confirmed — check this action'}</strong><p>Resolve the original action before another save. A local save is the only publication boundary in this demo.</p>{original && <p>{original.ok ? `Original ${original.value.action} succeeded · ${atTime(original.value.at)}.` : original.message}</p>}<div className="document-actions"><button className="button secondary" disabled={busy} onClick={() => void checkOutcome()}>Check original action</button>{known && (original ? <button className="button primary" disabled={busy} onClick={releaseRecovery}>Reload current state</button> : <><button className="button primary" disabled={busy} onClick={() => void execute(handle)}>Resume original action</button><button className="button secondary" disabled={busy} onClick={releaseRecovery}>Cancel unsaved action</button></>)}</div>{handle.action === 'publish' && !original && <p>For an uncommitted Publish after reopening, preview the original saved Draft again before resuming. A committed publication replays without another preview.</p>}</section>}
    {retained && model && <section className="notice warning"><h3>Review current saved content and your retained edits</h3><p>Your local fields below have been retained. Compare them before choosing which content to continue with.</p><details><summary>Current saved content</summary><WebsitePresentation content={model.content} preview /><WebsiteFaqs content={model.content} /></details><div className="document-actions"><button className="button secondary" onClick={() => { setInput(structuredClone(model.content)); setRetained(false); setFields({}); }}>Use current saved content</button><button className="button secondary" onClick={() => { setRetained(false); setReviewValid(false); session.invalidateReview(); }}>Keep my edits after reviewing latest</button></div></section>}
    {model && !editing && <div className="document-actions"><button className="button primary" disabled={busy || !!handle} onClick={onEdit}>Edit content</button>{model.basis.draftId && <button className="button secondary" disabled={busy} onClick={() => void showPreview()}>Preview saved Draft</button>}</div>}
    {model && <div className="cms-editor-grid">
      {editing && input ? <form className="cms-form" aria-busy={busy} onSubmit={e => { e.preventDefault(); run('save', true); }}><fieldset className="cms-form-fields" disabled={busy || loading}>
        <h2>{scope.kind === 'home' ? 'Homepage copy' : 'Venture presentation'}</h2><small>Plain text only. Formatting characters are displayed literally.</small>
        <label>{scope.kind === 'home' ? 'Supplementary heading' : 'Presentation heading'}<input value={input.heading} maxLength={120} onChange={e => change({ ...input, heading: e.target.value })} />{fieldError('heading')}</label>
        <label>Additional introduction<textarea value={input.introduction} maxLength={scope.kind === 'home' ? 600 : 800} onChange={e => change({ ...input, introduction: e.target.value })} />{fieldError('introduction')}</label>
        <fieldset><legend>Highlights · optional, up to 3</legend>{input.highlights.map((text, i) => <div className="cms-item" key={i}><label>Highlight {i + 1}<input value={text} maxLength={100} onChange={e => change({ ...input, highlights: input.highlights.map((v, n) => n === i ? e.target.value : v) })} />{fieldError(`highlight-${i}`)}</label><button type="button" className="text-button" onClick={() => change({ ...input, highlights: input.highlights.filter((_, n) => n !== i) })}>Remove highlight {i + 1}</button></div>)}<button type="button" className="button secondary" disabled={input.highlights.length >= 3} onClick={() => change({ ...input, highlights: [...input.highlights, ''] })}>Add highlight</button></fieldset>
        <label>Public illustration · optional<select value={input.image?.assetId ?? ''} onChange={e => change({ ...input, image: e.target.value ? { assetId: e.target.value, alt: input.image?.alt ?? '' } : null })}><option value="">None</option>{WEBSITE_ASSETS.filter(a => !a.ventureId || a.ventureId === scope.ventureId).map(a => <option value={a.id} key={a.id}>{a.label}</option>)}</select></label>
        {input.image && <label>Image alternative text<input value={input.image.alt} maxLength={160} onChange={e => change({ ...input, image: { ...input.image!, alt: e.target.value } })} />{fieldError('imageAlt')}</label>}
        <label>Primary action · optional<select value={input.cta.action} onChange={e => { const action = e.target.value as WebsiteInput['cta']['action']; change({ ...input, cta: action === 'NONE' || action === 'EXPLORE_PLOTS' ? { action } : { action, ventureId: scope.ventureId ?? state.catalog.ventures[0].id } }); }}><option value="NONE">None</option><option value="EXPLORE_PLOTS">Explore Plots</option><option value="VIEW_VENTURE_PLOTS">View plots</option><option value="ENQUIRE_VENTURE">Enquire</option></select></label>
        {'ventureId' in input.cta && (scope.kind === 'home' ? <label>Action venture<select value={input.cta.ventureId} onChange={e => change({ ...input, cta: { action: input.cta.action as 'VIEW_VENTURE_PLOTS' | 'ENQUIRE_VENTURE', ventureId: e.target.value } })}>{state.catalog.ventures.map(v => <option value={v.id} key={v.id}>{v.name}</option>)}</select></label> : <p>Action destination: {liveVenture?.name} · fixed to this presentation.</p>)}
        {scope.kind === 'home' && <fieldset><legend>Global FAQs · optional, up to 6</legend>{input.faqs.map((faq, i) => <div className="cms-item" key={faq.id ?? `new-${i}`}><label>Question {i + 1}<input value={faq.question} maxLength={120} onChange={e => change({ ...input, faqs: input.faqs.map((f, n) => n === i ? { ...f, question: e.target.value } : f) })} />{fieldError(`faq-question-${i}`)}</label><label>Answer {i + 1}<textarea value={faq.answer} maxLength={600} onChange={e => change({ ...input, faqs: input.faqs.map((f, n) => n === i ? { ...f, answer: e.target.value } : f) })} />{fieldError(`faq-answer-${i}`)}</label><div className="cms-item-actions"><button type="button" className="text-button" disabled={!i} aria-label={`Move question ${i + 1} up`} onClick={() => { const faqs = [...input.faqs]; [faqs[i - 1], faqs[i]] = [faqs[i], faqs[i - 1]]; change({ ...input, faqs }); }}>Move up</button><button type="button" className="text-button" disabled={i === input.faqs.length - 1} aria-label={`Move question ${i + 1} down`} onClick={() => { const faqs = [...input.faqs]; [faqs[i + 1], faqs[i]] = [faqs[i], faqs[i + 1]]; change({ ...input, faqs }); }}>Move down</button><button type="button" className="text-button" onClick={() => change({ ...input, faqs: input.faqs.filter((_, n) => n !== i) })}>Remove question {i + 1}</button></div></div>)}<button type="button" className="button secondary" disabled={input.faqs.length >= 6} onClick={() => change({ ...input, faqs: [...input.faqs, { id: null, question: '', answer: '' }] })}>Add FAQ</button></fieldset>}
        <div className="document-actions"><button type="submit" className="button primary" disabled={disabled}>{model.basis.draftId && !dirty ? 'Preview saved Draft' : 'Save & preview'}</button><button type="button" className="button secondary" disabled={disabled} onClick={() => run('save')}>Save draft</button><button type="button" className="text-button" disabled={busy} onClick={onExit}>Cancel local edits</button></div>
        {model.basis.draftId && <button type="button" className="text-button" disabled={disabled} onClick={() => setDiscard(true)}>Discard saved draft</button>}
      </fieldset></form> : <div className="cms-form"><h2>Current public content</h2><PublicWebsiteRegion preview read={scope.kind === 'home' ? publicHome : publicVenture} onAction={() => {}} />{scope.kind === 'home' && publicHome.value?.content && <WebsiteFaqs content={publicHome.value.content} />}</div>}
      <aside className="cms-preview" aria-label="Saved content preview"><h2 ref={previewHeading} tabIndex={-1}>Saved preview</h2>{preview ? <><p className="cms-preview-label"><strong>{preview.label}</strong> · Version {preview.versionNumber} · Revision {preview.review.draftRevision}</p>{dirty && <p className="cms-saved-warning">Saved content shown below · unsaved changes are not included.</p>}<WebsitePresentation content={preview.content} preview />{scope.kind === 'home' ? <WebsiteFaqs content={preview.content} /> : publicHome.value?.content ? <><p className="cms-guidance">Global FAQs · current public Homepage content</p><WebsiteFaqs content={publicHome.value.content} /></> : <p>Current public Homepage FAQ content is unavailable.</p>}{Object.keys(preview.validation).length > 0 && <p className="notice warning">Complete the indicated fields, save and preview again before publishing.</p>}<button className="button primary" disabled={!canPublish} onClick={() => run('publish')}>Publish</button>{(!reviewValid || basisChanged) && <p>Preview the current saved Draft again before publishing.</p>}</> : <p>Save &amp; preview to review the exact saved revision. Opening this panel creates no version.</p>}
      {handle?.action === 'publish' && !original && model.basis.draftId && <button className="button secondary" disabled={busy} onClick={() => void showPreview()}>Review original saved Draft</button>}
      <div className="cms-preview-live"><strong>Current live context · outside this publication</strong><p>Inventory names, descriptions, prices and availability remain current. Customer transactions recheck their own terms.</p>{liveVenture && campaignsIn(state.catalog).filter(c => c.ventureId === liveVenture.id && c.status === 'Active').map(c => <p key={c.id}>Current campaign: {c.title} · {campaignCounts(c, state).available} applicable available plots. {c.message}</p>)}<p>Preview actions are inert. Use View customer site to try an enquiry or booking.</p></div></aside>
    </div>}
    <details className="cms-history"><summary>History · Marketing only</summary>{history.length ? <ol>{history.map((h, i) => <li key={i}><strong>{h.action === 'save' ? 'Draft saved' : h.action === 'publish' ? 'Published' : 'Draft discarded'}</strong> · Version {h.versionNumber}, revision {h.revision} · {h.state}<br />{h.actor} · {atTime(h.at)} <button className="text-button" disabled={busy} onClick={() => void showVersion(h.versionId)}>View version {h.versionNumber}</button></li>)}</ol> : <p>No saved authoring history.</p>}{detail && <article className="cms-history-detail"><h3>Version {detail.versionNumber} · {detail.state}</h3><p>Created by {detail.createdBy} · {atTime(detail.createdAt)}</p>{detail.publishedAt && <p>Published by {detail.publishedBy} · {atTime(detail.publishedAt)}</p>}<p>Historical copy below. Inventory context elsewhere in this editor is current.</p><WebsitePresentation content={detail.content} preview /><WebsiteFaqs content={detail.content} /></article>}</details>
    {discard && <Modal type="discard" labelId="cms-discard-title" onClose={() => setDiscard(false)}><div className="modal-header"><h2 id="cms-discard-title">Discard saved {familyLabel} draft?</h2></div><div className="modal-body"><p>This unpublished version remains in internal history. Current public content stays unchanged.</p></div><footer className="modal-footer"><button className="button secondary" autoFocus onClick={() => setDiscard(false)}>Keep Draft</button><button className="button primary" onClick={() => { setDiscard(false); run('discard'); }}>Discard saved draft</button></footer></Modal>}
    {dirtyGuard.prompt}
  </section>;
}
