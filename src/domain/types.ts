import type { SalesState, BookingSalesContext } from './salesTypes.ts';
import type { DocumentState } from './documentTypes.ts';
import type { AcceptedSchedule, BookingPlan, FinanceState, PaymentEvidence } from './financeTypes.ts';
export type PlotStatus = 'Available' | 'Held' | 'Booked' | 'Sold' | 'Registered' | 'Restricted';
export type Facing = typeof import('./plotInventory.ts').DIRECTIONS[number] | 'Not recorded';
export type VentureId = 'grove' | 'meadows' | 'palm-springs';
export type ProfileId = 'aarav' | 'meera' | 'arjun' | `customer-${string}`;
export type Funding = 'self' | 'bank';
export type DemoBank = 'Demo Bank A' | 'Demo Bank B';
export type PaymentResult = 'success' | 'failure';
export interface SampleOffer { id: string; discountBasisPoints: number; appliesTo: 'base'; campaignId?: string; campaignRevision?: number; title?: string; message?: string; scope?: string }
export interface DemoCampaign { id: string; name: string; headline: string; offerId: string; ventureIds: readonly VentureId[] }
export interface DemoCatalog {
  sourceRevision?: 'river-oaks-source-2026-11-23';
  marketing?: {version: 1; campaigns: Campaign[]; protectedOffers: Record<string, SampleOffer>};
  layoutRevision?: 'river-oaks-photo-v1';
  rateRevision?: 'river-oaks-6500-v1';
  ventures: Venture[];
  plots: Plot[];
  campaigns: DemoCampaign[];
  offers: SampleOffer[];
  banks: DemoBank[];
}

export interface Customer { name: string; email: string; mobile: string }
export interface Profile extends Customer { id: ProfileId; revision?:number }
export interface Venture {
  /** Project lifecycle, independent of plot inventory availability. */
  lifecycleStatus?: import('./publicMarketing.ts').DevelopmentStatus;
  /** Reviewed portfolio label; legacy location/provenance stays intact. */
  portfolioLocation?: string;
  inventoryMode?: 'reference-only';
  revision?: number;
  description?: string;
  id: VentureId;
  name: string;
  location: string;
  region: string;
  kind: 'real' | 'fictional';
  layoutImage?: string;
  prefix: string;
  /** Integer paise per square yard. */
  rate: number;
  held: number[];
  booked: number[];
  sold: number[];
  restricted: number[];
}
export interface SitePlanParcel {
  source: 'river-oaks-photo-v1' | 'palm-springs-numbered-v1';
  number: number;
  points: [number, number][];
  label: [number, number];
  section: string;
  note?: string;
}
export interface Plot {
  survey?: import('./plotInventory.ts').Survey;
  /** Numbered inventory exists; individual measurements have not been recorded. */
  measurementsPending?: true;
  sourceRecord?: RiverSourceRecord;
  sourceMissing?: true;
  revision?: number;
  number?: string;
  id: string;
  ventureId: VentureId;
  area: number;
  dimensions: string;
  facing: Facing;
  road: number;
  /** Integer paise per square yard. */
  rate: number;
  /** Integer paise. */
  premium: number;
  initialStatus: PlotStatus;
  restrictionReason?: 'Mortgage';
  mortgageBank?: string;
  bankAvailability?: 'Not released' | 'Released';
  sitePlan?: SitePlanParcel;
}
/** All amounts are non-negative safe integers in paise. */
export interface Price {
  base: number;
  premium: number;
  discount: number;
  total: number;
  booking: number;
  balance: number;
}
export type PurchaseEventKind = 'booking-confirmed' | 'payment-recorded' | 'receipt-created' | 'bank-requested' | 'self-funded';
export interface PurchaseEvent {
  id: string;
  kind: PurchaseEventKind;
  occurredAt: string;
}
export interface PendingBankAssistance {
  profileId: ProfileId;
  customer: Customer;
  ventureId: VentureId;
  plotId: string;
  bank: DemoBank;
  status: 'Pending';
}
export interface DemoLoanRequest extends PendingBankAssistance {
  id: string;
  bookingId: string;
  createdAt: string;
}
export interface Purchase {
  schedule?:AcceptedSchedule;
  enquiryId?:string;
  quotationId?:string;
  id: string;
  requestId: string;
  paymentId: string;
  receiptId: string;
  profileId: ProfileId;
  customer: Customer;
  ventureId: VentureId;
  venture: Venture;
  plot: Plot;
  price: Price;
  offer: SampleOffer;
  funding: Funding;
  bank: DemoBank | null;
  loanRequest: DemoLoanRequest | null;
  createdAt: string;
  events: PurchaseEvent[];
}
export interface DemoState {
  /** Ephemeral, allowlisted server projections. Never accepted as mutation input. */
  serverView?: {
    allocatedPlotIds:string[];
    transientStaffId?:string;
    supportContext?:Record<string,ReturnType<typeof import('./supportReads.ts').getSupportPurchaseContext>>;
    registrationReady?:Record<string,import('./registrationReadiness.ts').RegistrationReadiness>;
    bankStatuses?:Record<string,ReturnType<typeof import('./registrationPurchaseContext.ts').validatedPurchaseBankStatuses>>;
  };
  customerDirectory?:import('./customerDirectory.ts').CustomerDirectory;
  administrationSchema?:1;
  staffAccess?:import('./staffAccess.ts').StaffAccessState;
  contactSettings?:import('./administrationTypes.ts').ContactSettings;
  administration?:import('./administrationTypes.ts').AdministrationState;
  websiteContentSchema?: 1;
  websiteContent?: import('./websiteTypes.ts').WebsiteState;
  management?: import('./managementTypes.ts').ManagementSettings;
  support?: import('./supportTypes.ts').SupportState;
  registration?: import('./registrationState.ts').RegistrationState;
  bankLoans?: import('./bankTypes.ts').BankState;
  collections?: import('./collectionTypes.ts').CollectionsState;
  documents:DocumentState;
  finance:FinanceState;
  paymentEvidence?:PaymentEvidence;
  sales:SalesState;
  workspace: WorkspaceState;
  version: 1;
  moneyUnit: 'paise';
  generation: string;
  revision: number;
  sequence: number;
  profileId: ProfileId;
  nextPayment: PaymentResult;
  profiles: Profile[];
  catalog: DemoCatalog;
  attempts: BookingAttempt[];
  purchases: Purchase[];
}
export interface BookingRequest {
  paymentPlan?:BookingPlan;
  salesContext?:BookingSalesContext;
  quote?: string;
  contextEpoch?: number;
  requestId: string;
  generation: string;
  ventureId: VentureId;
  plotId: string;
  profileId: ProfileId;
  customer: Customer;
  funding: Funding;
  bank: DemoBank;
}
export type BookingAttempt = { request: BookingRequest; createdAt: string } & (
  | { outcome: 'success'; purchaseId: string }
  | { outcome: 'failure' }
);
export type BookingResult =
  | { state: DemoState; purchase: Purchase; error?: never; paymentFailed?: never; quoteChanged?: never }
  | { state: DemoState; error: string; paymentFailed?: boolean; quoteChanged?: boolean; purchase?: never };
export type CustomerErrors = Partial<Record<keyof Customer, string>>;
export interface PlotFilters { status: string; area: string; facing: string; price: string }

export type DemoMode = 'customer' | 'staff' | 'marketing' | 'sales' | 'finance' | 'documents' | 'support' | 'management' | 'administration';
export type StaffProfile = import('./staffAccess.ts').StaffIdentity | {id:ProfileId;name:string;role:'customer'};
export interface ChangeEntry {
  id: string; requestId: string; entity: 'venture' | 'plot' | 'campaign' | 'enquiry' | 'plan' | 'document'; entityId: string; action?: string;
  staff: StaffProfile; at: string; fields: {field: string; before: string; after: string}[]; reason?: string;
}
export interface WorkspaceState {
  staff: StaffProfile;
  context: { mode: DemoMode; epoch: number; staffId?:string; accessRevision?:number };
  marketingStaff: StaffProfile;
  nextMarketing: PaymentResult;
  marketingSaves: {requestId:string;fingerprint:string;value:Campaign}[];
  nextSave: PaymentResult;
  history: ChangeEntry[];
  saves: {requestId: string; fingerprint: string; outcome: 'success' | 'failure'}[];
}
export type VenturePatch = Partial<Pick<Venture, 'name' | 'location' | 'description'>>;
export type PlotPatch = Partial<Pick<Plot, 'number' | 'dimensions' | 'facing' | 'road' | 'rate' | 'premium' | 'initialStatus' | 'mortgageBank' | 'bankAvailability'>>;
export interface StaffSaveRequest {
  requestId: string; generation: string; actorId: string; contextEpoch: number;
  entity: 'venture' | 'plot'; entityId: string; expectedRevision: number;
  changes: VenturePatch | PlotPatch; reason?: string;
}
export type WorkspaceError = 'validation' | 'permission' | 'stale' | 'protected' | 'simulated' | 'storage' | 'cancelled';
export type WorkspaceResult<T> = {ok: true; value: T; unchanged?: boolean; replayed?: boolean}
  | {ok: false; code: WorkspaceError; message: string; fields?: Record<string,string>};

export type CampaignStatus = 'Draft'|'Active'|'Paused'|'Ended';
export interface CampaignFields {kind?:'property'|'membership';membership?:import('./membershipCampaign.ts').MembershipContent;presentation?:import('./campaignPresentation.ts').CampaignPresentation;title:string;message:string;ventureId:VentureId|null;targetPlotIds:string[];discountBasisPoints:number|null}
export interface Campaign extends CampaignFields {id:string;revision:number;status:CampaignStatus;createdAt:string;updatedAt:string;legacyOfferId?:string}
export type MarketingAction = 'save'|'activate'|'pause'|'resume'|'end';
export interface MarketingRequest {requestId:string;campaignId:string;expectedRevision:number|null;generation:string;actorId:string;contextEpoch:number;action:MarketingAction;changes:Partial<CampaignFields>}
export type MarketingResult<T> = {ok:true;value:T;unchanged?:boolean;replayed?:boolean} | {ok:false;code:WorkspaceError|'transition'|'overlap';message:string;fields?:Record<string,string>};

export interface RiverSourceRecord {
  number:number; status:'Available'|'Booked'|'Registered';
  sudaArea:number; groundArea:number; squareArea:number;
  north:string; south:string; east:string; west:string;
  shape:number[][]|null; customer:string; documentNo:string; registrationDate:string;
}
