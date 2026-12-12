import { useEffect, useRef, useState } from 'react';

/** A one-way activation latch. Required anchors/text live outside this boundary. */
export function useNearContent<T extends HTMLElement>(requested = false) {
  const ref = useRef<T>(null), [activated, setActivated] = useState(requested);
  useEffect(() => {
    if (activated) return;
    const element = ref.current;
    if (!element) return;
    let observer: IntersectionObserver | undefined;
    const activate = () => setActivated(true);
    element.addEventListener('focusin', activate);
    try {
      observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { activate(); observer?.disconnect(); } }, { rootMargin: '300px 0px' });
      observer.observe(element);
    } catch { activate(); } // Required content remains usable without the enhancement.
    return () => { observer?.disconnect(); element.removeEventListener('focusin', activate); };
  }, [activated]);
  useEffect(() => { if (requested) setActivated(true); }, [requested]);
  return { ref, active: requested || activated };
}

export function useDemand<T>(load: () => Promise<T>, enabled = true) {
  const [state, setState] = useState<{ value?: T; failed?: boolean }>({}), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void load().then(value => { if (alive) setState({ value }); }, () => { if (alive) setState({ failed: true }); });
    return () => { alive = false; };
  }, [load, enabled, attempt]);
  return { ...state, retry: () => { setState({}); setAttempt(n => n + 1); } };
}

/** Normal content is always visible. Fade only a newly entering lower section,
 * once; focus/direct navigation/reduced motion cancel the cosmetic animation. */
export function useSectionReveals(view: string) {
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const animations = new Set<Animation>();
    const stop = () => { animations.forEach(a => a.cancel()); animations.clear(); };
    let observer: IntersectionObserver | undefined;
    const direct = () => /section=|^#(?:projects|about|gallery|contact)/.test(location.hash);
    const focus = (event: FocusEvent) => { animations.forEach(a => { if ((a.effect as KeyframeEffect)?.target?.contains(event.target as Node)) a.cancel(); }); };
    try {
      observer = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        observer?.unobserve(entry.target);
        if (media.matches || direct() || entry.target.contains(document.activeElement) || typeof entry.target.animate !== 'function') return;
        const animation = entry.target.animate([{ opacity: .82 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        animations.add(animation); animation.onfinish = () => animations.delete(animation);
      }));
      document.querySelectorAll('.lp-about,.lp-principles,.lp-people,.lp-gallery,.lp-community,.lp-contact,.venture-gallery').forEach(element => {
        if (element.getBoundingClientRect().top >= innerHeight) observer?.observe(element);
      });
    } catch { /* Visible is the default, including failed/missing observers. */ }
    media.addEventListener('change', stop); document.addEventListener('focusin', focus); window.addEventListener('hashchange', stop);
    return () => { observer?.disconnect(); stop(); media.removeEventListener('change', stop); document.removeEventListener('focusin', focus); window.removeEventListener('hashchange', stop); };
  }, [view]);
}
