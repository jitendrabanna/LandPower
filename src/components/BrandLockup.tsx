import { BRAND } from '../config/brand.ts';

/** Fixed D12 text wordmark; supplementary CMS copy cannot edit identity. */
export function BrandLockup(){return <span className="brand-lockup"><span className="brand-type"><strong>{BRAND.name}</strong><span>{BRAND.descriptor}</span></span></span>;}
