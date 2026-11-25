import { useLayoutEffect, useRef, useState } from 'react';
import type { DemoState } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import type { WebsiteContent, WebsiteCta, WebsitePublicDto, WebsiteScope } from '../domain/websiteTypes.ts';
import { WEBSITE_ASSETS } from '../data/websiteDefaults.ts';
import { loadWebsitePublic } from '../services/mockWebsiteService.ts';
import { WebsitePublicReadGuard } from '../domain/websitePublicView.ts';
import './website.css';

export const websiteCtaLabel = (action: WebsiteCta['action']) => ({ NONE: '', EXPLORE_PLOTS: 'Explore Plots', VIEW_VENTURE_PLOTS: 'View plots', ENQUIRE_VENTURE: 'Enquire' })[action];
export { websiteDestination } from '../domain/websiteNavigation.ts';
export function useWebsitePublic(store: DemoStore, state: DemoState, scope: WebsiteScope) {
  const lifetime = `${state.generation}:${state.workspace.context.epoch}:${state.profileId}:${scope.familyId}`;
  const publicationGeneration = state.websiteContent?.publicGeneration ?? -1;
  const [saved, setSaved] = useState<{ lifetime: string; publicationGeneration: number; value: WebsitePublicDto | null; error: string } | null>(null);
  const [retry, setRetry] = useState(0), guard = useRef(new WebsitePublicReadGuard());
  const current = useRef({ scope, generation: state.generation, publicationGeneration, lifetime, epoch: state.workspace.context.epoch, profileId: state.profileId }); current.current = { scope, generation: state.generation, publicationGeneration, lifetime, epoch: state.workspace.context.epoch, profileId: state.profileId };
  useLayoutEffect(() => {
    const controller = new AbortController(), g = guard.current, start = current.current, ticket = g.begin(start.scope, start.generation, start.publicationGeneration);
    void loadWebsitePublic(store, start.scope, { signal: controller.signal }).then(r => {
      const latest = current.current;
      const canonical = store.getSnapshot().data;
      if (controller.signal.aborted || latest.lifetime !== start.lifetime || !ticket.current(latest.scope, latest.generation, latest.publicationGeneration) || !ticket.current(latest.scope, canonical.generation, canonical.websiteContent?.publicGeneration ?? -1) || canonical.workspace.context.epoch !== start.epoch || canonical.profileId !== start.profileId) return;
      setSaved({ lifetime, publicationGeneration, value: r.ok ? r.value : null, error: r.ok ? '' : 'Supplementary content unavailable. Please retry.' });
    });
    return () => { controller.abort(); g.invalidate(); };
  }, [store, lifetime, publicationGeneration, retry]);
  const accepted = saved?.lifetime === lifetime && saved.publicationGeneration === publicationGeneration ? saved : null;
  return { value: accepted?.value ?? null, error: accepted?.error ?? '', loading: !accepted, retry: () => setRetry(n => n + 1) };
}
function WebsiteImage({ assetId, alt }: { assetId: string; alt: string }) {
  const [failed, setFailed] = useState(false), asset = WEBSITE_ASSETS.find(a => a.id === assetId);
  return failed || !asset ? <p className="cms-image-fallback">Illustration unavailable. {alt}</p> : <figure className="cms-image"><img src={asset.path} alt={alt} onError={() => setFailed(true)} /><figcaption>Fictional illustration · Demo</figcaption></figure>;
}
/** Shared fixed template. Text is never parsed as HTML, Markdown or expressions. */
export function WebsitePresentation({ content, preview = false, onAction }: { content: WebsiteContent; preview?: boolean; onAction?: (cta: WebsiteCta) => void }) {
  return <div className="cms-presentation">
    {content.heading && <h2>{content.heading}</h2>}{content.introduction && <p className="cms-text">{content.introduction}</p>}
    {content.highlights.length > 0 && <ul>{content.highlights.map((text, i) => <li key={i} className="cms-text">{text}</li>)}</ul>}
    {content.image && <WebsiteImage key={content.image.assetId + content.image.alt} {...content.image} />}
    {content.cta.action !== 'NONE' && <div className="cms-cta"><button className="button primary" disabled={preview} onClick={() => onAction?.(content.cta)}>{websiteCtaLabel(content.cta.action)}</button>{preview && <small>Preview only · {content.cta.action === 'EXPLORE_PLOTS' ? 'Existing plot browsing' : content.cta.action === 'ENQUIRE_VENTURE' ? 'Venture enquiry form' : 'Selected venture plots'}</small>}</div>}
  </div>;
}
export function WebsiteFaqs({ content }: { content: WebsiteContent }) {
  if (!content.faqs.length) return null;
  return <section className="cms-faq" aria-label="Website frequently asked questions"><h2>Frequently asked questions</h2>{content.faqs.map(f => <details key={f.id}><summary>{f.question}</summary><p className="cms-text">{f.answer}</p></details>)}</section>;
}
export function PublicWebsiteRegion({ read, onAction, preview = false }: { read: ReturnType<typeof useWebsitePublic>; onAction: (cta: WebsiteCta) => void; preview?: boolean }) {
  if (read.loading) return <p className="cms-loading" role="status">Loading supplementary content…</p>;
  if (read.error || read.value?.status === 'UNAVAILABLE' || !read.value?.content) return <div className="notice cms-unavailable" role="status"><span>Supplementary content unavailable.</span><button className="text-button" onClick={read.retry}>Retry content</button></div>;
  return <WebsitePresentation content={read.value.content} onAction={onAction} preview={preview} />;
}
