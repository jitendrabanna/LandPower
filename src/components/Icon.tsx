const paths = {
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
  scales: <><path d="M12 3v18M7 21h10M4 6h16M5 6l-3 8h6L5 6Zm14 0-3 8h6l-3-8ZM2 14a3 3 0 0 0 6 0m8 0a3 3 0 0 0 6 0"/></>,
  shield: <><path d="M12 3c3 2 6 3 9 3v6c0 5-4 8-9 10-5-2-9-5-9-10V6c3 0 6-1 9-3Z"/></>,
  trendingUp: <><path d="m3 17 6-6 4 4L21 7M15 7h6v6"/></>,
  arrowRight: <><path d="M3 12h18m-6-6 6 6-6 6"/></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="1"/><path d="m3 6 9 7 9-7"/></>,
  chat: <><path d="M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.5-4.8A9 9 0 1 1 21 11Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 6h14M5 18h14"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/></>,
  map: <><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/></>,
  user: <><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
  sliders: <><path d="M3 6h7m4 0h7M3 12h13m4 0h1M3 18h2m4 0h12"/><circle cx="12" cy="6" r="2"/><circle cx="18" cy="12" r="2"/><circle cx="7" cy="18" r="2"/></>,
  check: <><path d="m5 12 4 4L19 6"/></>,
  checkCircle: <><circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/></>,
  chevron: <><path d="m9 5 7 7-7 7"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  list: <><path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/></>,
  pin: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></>,
  layers: <><path d="m12 3 10 6-10 6L2 9zM2 13l10 6 10-6M2 17l10 6 10-6"/></>,
  size: <><path d="M9 3H3v6m12 12h6v-6M3 3l7 7m11 11-7-7"/></>,
  compass: <><path d="m21 3-7 18-3-8-8-3z"/></>,
  road: <><path d="M8 3 3 21M16 3l5 18M12 3v3m0 4v4m0 4v3"/></>,
  leaf: <><path d="M20 3C8 2 3 8 5 14c3 7 15 5 15-11ZM4 21 16 8M9 15v-5m0 5h5"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/></>,
  warning: <><path d="m12 3 10 18H2zM12 9v5m0 3v1"/></>,
  close: <><path d="m6 6 12 12M18 6 6 18"/></>,
  bank: <><path d="m12 3 10 6H2zm-8 8v8m5-8v8m6-8v8m5-8v8M2 21h20"/></>,
  card: <><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 9h20M6 15h4"/></>,
  receipt: <><path d="M14 2H5v20h14V7zM14 2v6h5M8 12h8m-8 4h8"/></>,
  print: <><path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v8H6zM17 12h1"/></>,
  reset: <><path d="M3 10a9 9 0 1 1 2 9M3 3v7h7"/></>,
  home: <><path d="m2 11 10-9 10 9M5 9v13h5v-7h4v7h5V9"/></>,
};
export type IconName = keyof typeof paths;
export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return <svg className={`icon ${className}`} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

