import { BRAND } from '../config/brand.ts';

/** Original artwork, byte-for-byte. CSS compensates for transparent canvas only. */
export function BrandLockup(){return <span className="lp-logo"><img src="/assets/land-power/logo-original.webp" width="2048" height="2048" alt={`${BRAND.name} — ${BRAND.descriptor}`} /></span>;}
