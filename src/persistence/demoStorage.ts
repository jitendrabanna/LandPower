import { isCustomerId, readCustomerDirectory } from '../domain/customerDirectory.ts';
import { upgradeRiverSource } from '../data/riverSourceMigration.ts';
import { readCollections } from './collectionStorage.ts';
import { readBankState } from './bankStorage.ts';
import { BRAND } from '../config/brand.ts';
import { PROFILES } from '../data/sampleData.ts';
import { seedCatalog, upgradePlanCatalog } from '../data/seedCatalog.ts';
import { upgradeRiverOaksRate } from '../data/riverOaksRate.ts';
import { upgradeMarketing } from '../data/marketingMigration.ts';
import { SAMPLE_OFFER } from '../data/campaign.ts';
import { readCatalog, readOffer, readPlot, readVenture } from './catalogStorage.ts';
import { readAttempts } from './attemptStorage.ts';
import { readWorkspace } from './workspaceStorage.ts';
import { readSales } from './salesStorage.ts';
import { readAcceptedSchedule, readFinance, readPaymentEvidence } from './financeStorage.ts';
import { readDocuments } from './documentStorage.ts';
import { validRequestId } from '../domain/attempts.ts';
import { STORAGE_MESSAGES, storageMessage } from '../utils/customerMessages.ts';
import { newState } from '../domain/booking.ts';
import { readRegistrationState } from '../domain/registrationState.ts';
import { readSupportState } from '../domain/supportState.ts';
import { readManagement } from '../domain/managementTypes.ts';
import { migrateWebsite } from '../domain/websiteState.ts';
import { migrateAdministration } from '../domain/administration.ts';
import { priceFor } from '../domain/pricing.ts';
import { bookingEvents } from '../domain/activity.ts';
import { createLoanRequest } from '../domain/funding.ts';
import type { Customer, DemoLoanRequest, DemoState, Price, Profile, ProfileId, Purchase } from '../domain/types.ts';

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
const INVALID = STORAGE_MESSAGES.invalid;
const WRITE_FAILED = STORAGE_MESSAGES.write;
function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(INVALID);
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error(INVALID);
  return value;
}
function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error(INVALID);
  return value;
}
function profileId(value: unknown): ProfileId {
  if (!isCustomerId(value)) throw new Error(INVALID);
  return value;
}
function customer(value: unknown): Customer {
  const c = record(value);
  return { ...c, name: text(c.name), email: text(c.email), mobile: text(c.mobile) };
}

/** Validate untrusted browser data and retain the existing v1 storage contract. */
export function readState(raw: string | null): DemoState {
  if (raw === null) return newState();
  let s: Record<string, unknown>;
  try { s = record(JSON.parse(raw) as unknown); } catch { throw new Error(INVALID); }
  if (s.version !== 1 || (s.moneyUnit !== undefined && s.moneyUnit !== 'paise') || !['success', 'failure'].includes(String(s.nextPayment)) || !Array.isArray(s.profiles) || !Array.isArray(s.purchases)) throw new Error(INVALID);
  // Unmarked v1 data used whole rupees. New data is explicitly tagged integer paise.
  const scale = s.moneyUnit === 'paise' ? 1 : 100;
  const catalog = readCatalog(s.catalog === undefined ? seedCatalog() : upgradeRiverOaksRate(upgradePlanCatalog(readCatalog(s.catalog))));
  const amount = (value: unknown): number => {
    const scaled = BigInt(integer(value)) * BigInt(scale);
    if (scaled > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(INVALID);
    return Number(scaled);
  };
  const profiles: Profile[] = s.profiles.map((value: unknown) => {
    const p = record(value);
    if(p.revision!==undefined)integer(p.revision);
    return { ...customer(p), id: profileId(p.id), ...(p.revision===undefined?{}:{revision:integer(p.revision)}) };
  });
  if (new Set(profiles.map(p => p.id)).size !== profiles.length || !PROFILES.every(required => profiles.some(p => p.id === required.id))) throw new Error(INVALID);
  const ids = new Set<string>();
  const requestIds = new Set<string>();
  const plotIds = new Set<string>();
  const sequence = integer(s.sequence);
  const purchases: Purchase[] = s.purchases.map((value: unknown) => {
    const p = record(value);
    const plotRecord = record(p.plot);
    const ventureRecord = record(p.venture);
    if (s.attempts !== undefined && (p.offer === undefined || ventureRecord.kind === undefined || ventureRecord.sold === undefined)) throw new Error(INVALID);
    // Validate the ACCEPTED snapshots against themselves, never today's rate,
    // dimensions, venture description or offer. Legacy missing terms were 2%.
    const venture = readVenture({...ventureRecord, rate:amount(ventureRecord.rate),
      kind:ventureRecord.kind ?? 'fictional', sold:ventureRecord.sold ?? []});
    const plot = readPlot({...plotRecord, rate:amount(plotRecord.rate), premium:amount(plotRecord.premium)});
    if (venture.id !== p.ventureId || plot.ventureId !== venture.id || plot.initialStatus !== 'Available') throw new Error(INVALID);
    const offer = readOffer(p.offer === undefined ? SAMPLE_OFFER : p.offer);
    const price = priceFor(plot, offer);
    const savedPrice = record(p.price);
    for (const key of Object.keys(price) as (keyof Price)[]) if (amount(savedPrice[key]) !== price[key]) throw new Error(INVALID);
    const id = text(p.id);
    const requestId = p.requestId === undefined && s.attempts === undefined ? `REQ-LEGACY-${id}` : p.requestId;
    if (!validRequestId(requestId) || requestIds.has(requestId)) throw new Error(INVALID);
    const number = id.match(/^RT-D01-(\d{4,})$/)?.[1];
    if (!number || Number(number) < 1 || Number(number) > sequence || ids.has(id) || plotIds.has(plot.id) || p.paymentId !== `PAY-DEMO-${number}` || p.receiptId !== `RCT-DEMO-${number}`) throw new Error(INVALID);
    if (!['self', 'bank'].includes(String(p.funding)) || (p.funding === 'bank' && !['Demo Bank A', 'Demo Bank B'].includes(String(p.bank))) || (p.funding === 'self' && p.bank !== null)) throw new Error(INVALID);
    const createdAt = text(p.createdAt);
    if (!Number.isFinite(Date.parse(createdAt))) throw new Error(INVALID);
    const savedCustomer = customer(p.customer);
    const ownerId = profileId(p.profileId);
    const funding = p.funding === 'bank' ? 'bank' : 'self';
    const bank = funding === 'self' ? null : p.bank === 'Demo Bank A' ? 'Demo Bank A' : 'Demo Bank B';
    let loanRequest = createLoanRequest({ profileId: ownerId, customer: savedCustomer, funding, bank, plot }, id, createdAt);
    // Backfill earlier D01 bank choices; reject inconsistent saved loan records.
    if (p.loanRequest !== undefined) {
      if (!loanRequest) { if (p.loanRequest !== null) throw new Error(INVALID); }
      else {
        const savedLoan = record(p.loanRequest);
        for (const key of Object.keys(loanRequest) as (keyof DemoLoanRequest)[]) {
          if (key === 'customer') {
            const savedContact = customer(savedLoan.customer);
            if ((['name', 'email', 'mobile'] as const).some(k => savedContact[k] !== savedCustomer[k])) throw new Error(INVALID);
          } else if (savedLoan[key] !== loanRequest[key]) throw new Error(INVALID);
        }
        loanRequest = { ...savedLoan, ...loanRequest, customer: customer(savedLoan.customer) };
      }
    }
    const events = bookingEvents(id, p.funding === 'bank' ? 'bank' : 'self', createdAt);
    // Older v1 purchases already saved the atomic commit time and record references.
    // Backfill their activity once; never silently repair malformed saved events.
    if (p.events !== undefined) {
      if (!Array.isArray(p.events) || p.events.length !== events.length) throw new Error(INVALID);
      events.forEach((expected, index) => {
        const saved = record((p.events as unknown[])[index]);
        if (saved.id !== expected.id || saved.kind !== expected.kind || saved.occurredAt !== createdAt) throw new Error(INVALID);
        events[index] = { ...saved, id: text(saved.id), kind: expected.kind, occurredAt: text(saved.occurredAt) };
      });
    }
    ids.add(id); requestIds.add(requestId); plotIds.add(plot.id);
    const purchase:Purchase = {
      // Retain compatible extensions, including unsupported legacy milestone flags.
      // D09 validates evidence before projecting completion; loading must not erase a claim.
      ...p,
      id, requestId, paymentId: text(p.paymentId), receiptId: text(p.receiptId),
      profileId: ownerId, customer: savedCustomer,
      ventureId: venture.id, venture: { ...ventureRecord, ...structuredClone(venture) }, plot: { ...plotRecord, ...structuredClone(plot) }, price: { ...savedPrice, ...price }, offer: p.offer === undefined ? structuredClone(offer) : { ...record(p.offer), ...structuredClone(offer) },
      funding, bank, loanRequest,
      ...(p.enquiryId===undefined?{}:{enquiryId:text(p.enquiryId)}),...(p.quotationId===undefined?{}:{quotationId:text(p.quotationId)}),
      createdAt, events,
    };
    if(p.schedule!==undefined)purchase.schedule=readAcceptedSchedule(p.schedule,purchase);
    return purchase;
  });
  if (purchases.some(p => !profiles.some(profile => profile.id === p.profileId))) throw new Error(INVALID);
  // Fresh demos have exactly two prepared profiles. Preserve a legacy third owner
  // only when needed to keep their existing saved purchases accessible.
  const activeProfiles = profiles.filter(p => p.id !== 'arjun' || purchases.some(purchase => purchase.profileId === p.id));
  const selectedProfile = profileId(s.profileId);
  const generation = text(s.generation);
  const attempts = readAttempts(s.attempts, purchases, generation, profiles);
  const base = {
    workspace: readWorkspace(s.workspace),
    version: 1, moneyUnit: 'paise', generation, revision: integer(s.revision), sequence,
    profileId: activeProfiles.some(p => p.id === selectedProfile) ? selectedProfile : 'aarav', nextPayment: s.nextPayment === 'failure' ? 'failure' : 'success',
    profiles: activeProfiles, catalog:readCatalog(upgradeRiverSource(upgradeMarketing(catalog,purchases),purchases)), attempts, purchases,
  } satisfies Omit<DemoState,'sales'|'finance'|'documents'>;
  const finance=readFinance(s.finance,base);
  const extended={...base,finance,sales:readSales(s.sales,{...base,finance})};
  const result:DemoState={...extended,documents:readDocuments(s.documents,extended)};
  result.customerDirectory=readCustomerDirectory(s.customerDirectory,profiles);
  if(s.paymentEvidence!==undefined)result.paymentEvidence=readPaymentEvidence(s.paymentEvidence,result);
  result.collections=readCollections(s.collections);
  result.bankLoans=readBankState(s.bankLoans);
  result.registration=readRegistrationState(s.registration);
  result.support=readSupportState(s.support);
  result.management=readManagement(s.management);
  return {...s,...result,...migrateWebsite(s),...migrateAdministration(s,result)} as DemoState;
}

export interface DemoSnapshot { data: DemoState; error: string }
export interface WorkspaceTransport {
  read<T>(action:string,args:unknown,signal?:AbortSignal):Promise<T>;
  authorize():Promise<void>;
  call<T>(action:string,request:unknown,signal:AbortSignal):Promise<T>;
  refresh():Promise<void>;
  confirmed(request:unknown):boolean;
}
/** Browser-local persistence only. This is not a production concurrency mechanism. */
export class DemoStore {
  remote?:WorkspaceTransport;
  viewState:Record<string,unknown>={};
  private storage: StorageAdapter;
  private snapshot: DemoSnapshot;
  private listeners = new Set<() => void>();
  private projected=false;

  constructor(storage: StorageAdapter, projected=false) {
    this.projected=projected;
    this.storage = storage;
    this.snapshot = { data: newState(), error: '' };
    try {
      const raw = storage.getItem(BRAND.storageKey);
      const data = raw !== null ? (projected?JSON.parse(raw) as DemoState:readState(raw)) : this.snapshot.data;
      // Persist the normalized v1 snapshot, including activity backfilled from saved records.
      const normalized = JSON.stringify(data);
      if (raw !== normalized) storage.setItem(BRAND.storageKey, normalized);
      this.snapshot = { data, error: '' };
    } catch (error) { this.snapshot = { ...this.snapshot, error: storageMessage(error) }; }
  }

  getSnapshot = (): DemoSnapshot => this.snapshot;
  /** Read-only reporting capture: one saved read, no reseed/reset or source publication. */
  readForReport(): DemoState {
    const raw=this.storage.getItem(BRAND.storageKey);
    if(raw===null)throw new Error('Saved data is unavailable. Reopen after restoring the demo.');
    return this.projected?JSON.parse(raw) as DemoState:readState(raw);
  }
  /** Reread the one saved dataset, including changes awaiting a storage event. */
  refresh(): DemoSnapshot {
    try {
      const raw = this.storage.getItem(BRAND.storageKey);
      // Browser-cleared storage needs one persisted generation, otherwise each
      // async reload would generate another reset and never finish loading.
      if (raw === null) this.reset();
      else this.synchronize(raw);
    }
    catch (error) { this.publish({ ...this.snapshot, error: storageMessage(error) }); }
    return this.snapshot;
  }
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private publish(snapshot: DemoSnapshot): void {
    this.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }
  update(update: (state: DemoState) => DemoState, options?: {requireExisting?: boolean}): DemoState {
    if(this.remote)throw Error('Use the authenticated workspace service to save changes.');
    try {
      const raw = this.storage.getItem(BRAND.storageKey);
      if(raw===null&&options?.requireExisting)throw new Error('Saved reporting source is unavailable. Restore the saved data or explicitly reset the demo.');
      const current = raw !== null ? readState(raw) : newState();
      const next = update(current);
      // An idempotent replay returns the existing state; no second write or
      // payment scenario consumption is needed. Missing storage is a new demo.
      try { if (next !== current || raw === null) this.storage.setItem(BRAND.storageKey, JSON.stringify(next)); }
      catch { throw new Error(WRITE_FAILED); }
      this.publish({ data: next, error: '' });
      return next;
    } catch (error) {
      const message = storageMessage(error);
      this.publish({ ...this.snapshot, error: message });
      throw new Error(message, { cause: error });
    }
  }
  reset(): void {
    if(this.remote)throw Error('Server records cannot be reset from Demo Controls.');
    const next = newState();
    try { this.storage.setItem(BRAND.storageKey, JSON.stringify(next)); }
    catch { this.publish({ ...this.snapshot, error: WRITE_FAILED }); throw new Error(WRITE_FAILED); }
    this.publish({ data: next, error: '' });
  }
  synchronize(raw: string | null): void {
    try { this.publish({ data: this.projected&&raw?JSON.parse(raw) as DemoState:readState(raw), error: '' }); }
    catch (error) { this.publish({ ...this.snapshot, error: storageMessage(error) }); }
  }
}
