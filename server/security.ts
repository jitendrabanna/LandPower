import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt as nativeScrypt, timingSafeEqual } from 'node:crypto';

export class ApiError extends Error {
  status: number;
  code?: string;
  field?: string;
  constructor(status: number, message: string, code?: string, field?: string) { super(message); this.status = status; this.code=code; this.field=field; }
}
export const fail = (status: number, message: string, code?: string, field?: string): never => { throw new ApiError(status, message, code, field); };
export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const token = () => randomBytes(32).toString('base64url');
export function canonical(value: unknown): string {
  if(value===undefined)fail(400,'Request data is required.');
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical((value as Record<string,unknown>)[k])).join(',')+'}';
}
export function exact(value: unknown, fields: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !fields.includes(k))) fail(400, 'Unsupported request fields.');
  return value as Record<string, unknown>;
}
export function text(value: unknown, label: string, max: number, required = true): string {
  if (typeof value !== 'string') fail(400, `${label} is required.`);
  const s = (value as string).trim();
  if ((required && !s) || s.length > max || [...s].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) fail(400, `${label} must be plain text, up to ${max} characters.`);
  return s;
}
export function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(value)) fail(400, 'Invalid record or operation identity.');
  return value as string;
}
export function email(value: unknown): string {
  const e = text(value, 'Email', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) fail(400, 'Enter a valid email address.');
  return e;
}
export function paise(value: unknown): string {
  const s = text(value, 'Price in INR', 20);
  if (!/^\d{1,14}(\.\d{1,2})?$/.test(s)) fail(400, 'Enter a positive INR price with at most two decimal places.');
  const [whole, fraction = ''] = s.split('.');
  const n = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (n <= 0n || n > BigInt(Number.MAX_SAFE_INTEGER)) fail(400, 'Price is outside the supported range.');
  return n.toString();
}
export function customerInput(value: unknown) {
  const v = exact(value, ['name','email','mobile','aadhaar','pan','location']);
  const name = text(v.name, 'Full name', 100), e = email(v.email), mobile = text(v.mobile, 'Mobile', 24);
  if (!/^\+?[\d ()-]{8,24}$/.test(mobile) || mobile.replace(/\D/g, '').length < 8 || mobile.replace(/\D/g, '').length > 15) fail(400, 'Enter a mobile number with 8–15 digits.');
  const aadhaar = text(v.aadhaar, 'Aadhaar number', 16).replace(/[ -]/g, '');
  // Syntax only: this does not verify identity or claim UIDAI verification.
  if (!/^[2-9]\d{11}$/.test(aadhaar) || /^(\d)\1{11}$/.test(aadhaar)) fail(400, 'Aadhaar must contain 12 digits and start with 2–9.');
  const pan = text(v.pan ?? '', 'PAN number', 10, false).toUpperCase();
  if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) fail(400, 'PAN must contain five letters, four digits and one letter.');
  const location = text(v.location ?? '', 'Location', 240, false);
  return { name, email: e, mobile, aadhaar, pan, location };
}
export function internationalPhone(value:unknown):string {
  const phone=text(value,'Mobile',24).replace(/[ ()-]/g,'');
  if(!/^\+[1-9]\d{7,14}$/.test(phone))fail(400,'Include the country code, for example +91 for India or +974 for Qatar.');
  return phone;
}
export function password(value: unknown): string {
  if (typeof value !== 'string' || value.length < 15 || value.length > 128) fail(400, 'Use a password of 15–128 characters.');
  return value as string;
}
function derive(p: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => nativeScrypt(p, salt, 64, {N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024}, (error, key) => error ? reject(error) : resolve(key)));
}
export async function passwordHash(p: string) {
  password(p);
  return storedPasswordVerifier(p);
}
/** Low-level verifier; policy is enforced by every caller. Provisioning is server-only. */
export async function storedPasswordVerifier(p:string) {
  const salt = randomBytes(16), key = await derive(p, salt);
  return `scrypt-v1:${salt.toString('hex')}:${key.toString('hex')}`;
}
export async function passwordMatches(p: string, saved: string) {
  const [version, salt, expected] = saved.split(':');
  if (version !== 'scrypt-v1' || !salt || !expected) return false;
  const actual = await derive(p, Buffer.from(salt, 'hex')), target = Buffer.from(expected, 'hex');
  return actual.length === target.length && timingSafeEqual(actual, target);
}
export function protection(encryptionKey: string, lookupKey: string) {
  if (![encryptionKey, lookupKey].every(k => /^[a-f\d]{64}$/i.test(k)) || encryptionKey === lookupKey) throw new Error('Two independent 32-byte identity keys are required.');
  const key = Buffer.from(encryptionKey, 'hex');
  return {
    seal(value: string, context: string) {
      const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(context));
      const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
      return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
    },
    open(value: string, context: string) {
      const [v, iv, tag, body] = value.split('.');
      if (v !== 'v1') throw new Error('Unsupported encrypted value.');
      const cipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
      cipher.setAAD(Buffer.from(context)); cipher.setAuthTag(Buffer.from(tag, 'base64url'));
      return Buffer.concat([cipher.update(Buffer.from(body, 'base64url')), cipher.final()]).toString('utf8');
    },
    lookup(value: string) { return createHmac('sha256', Buffer.from(lookupKey, 'hex')).update(value).digest('hex'); },
  };
}
