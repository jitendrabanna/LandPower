import {useEffect,useState} from 'react';
import {api} from '../portal/api.ts';
import {validAppearance} from '../domain/websiteAppearance.ts';
import type {WebsiteAppearance} from '../domain/websiteAppearance.ts';
import {appearanceUpdateEvent,latestAppearanceRevision} from '../services/galleryUpdates.ts';

export function useWebsiteAppearance() {
  const [value,setValue] = useState<WebsiteAppearance|null>(null);
  useEffect(() => {
    let alive = true, sequence = 0, accepted = 0;
    const read = async () => {
      const request = ++sequence;
      try {
        const result = await api<WebsiteAppearance>('/public/appearance');
        if (!alive || request !== sequence) return;
        if (!validAppearance(result) || result.revision < Math.max(accepted,latestAppearanceRevision())) { setValue(null); return; }
        accepted = result.revision; setValue(result);
      } catch { if (alive && request === sequence) setValue(null); }
    };
    const visible = () => { if (document.visibilityState === 'visible') void read(); };
    const changed = () => { setValue(null); void read(); };
    void read();
    window.addEventListener(appearanceUpdateEvent,changed);
    window.addEventListener('focus',visible); document.addEventListener('visibilitychange',visible);
    return () => { alive = false; window.removeEventListener(appearanceUpdateEvent,changed); window.removeEventListener('focus',visible); document.removeEventListener('visibilitychange',visible); };
  },[]);
  return value;
}
