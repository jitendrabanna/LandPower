import { staffIdentity } from './staffAccess.ts';
import { hasStaffMode } from './staffAccess.ts';
import type { DemoState } from './types.ts';
import type { BankAction, BankResult, BankRoute, BankRouteId, BankState, BankUpdateScenario } from './bankTypes.ts';

export const BANK_ROUTES:readonly BankRoute[]=[{id:'hdfc-demo',name:'HDFC Bank',marker:'Demo routing'},{id:'idbi-demo',name:'IDBI Bank',marker:'Demo routing'}];
// Preference identities are distinct from historical integration routes; nothing is submitted.
export const BANK_IDENTITIES = [{id:'hdfc',name:'HDFC Bank',bookingPreference:true},...BANK_ROUTES.map(b=>({id:b.id,name:b.name,bookingPreference:false}))] as const;
export const BOOKING_REQUEST_BANKS=BANK_IDENTITIES.filter(b=>b.bookingPreference).map(({id,name})=>({id,name}));
export const BANK_DISCLOSURE='I authorise only the displayed demo package and selected samples for the selected simulated bank route. No real external transmission occurs. This is demonstration authorisation, not legal consent certification.';
export const emptyBankUpdate=():BankUpdateScenario=>({referralId:null,kind:'No change',amount:null,question:'Fictional demo query: please clarify the stated purpose.',reason:'Fictional demo decision: this demonstration request was declined.',category:null});
export const newBankState=():BankState=>({version:1,routes:structuredClone([...BANK_ROUTES]),sequence:0,nextRequest:'success',nextUpdate:emptyBankUpdate(),referrals:[],versions:[],grants:[],queries:[],bankEvents:[],publicEvents:[],notes:[],operations:[],recovery:[]});
export const bankState=(s:Pick<DemoState,'bankLoans'>)=>s.bankLoans??newBankState();
const canonical=(x:unknown):unknown=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)])):x;
export const bankFingerprint=(x:unknown):string=>JSON.stringify(canonical(x));
export class BankError extends Error {code:Exclude<BankResult<never>,{ok:true}>['code'];constructor(code:BankError['code'],message:string){super(message);this.code=code;}}
export function requireBank(value:unknown,message:string,code:BankError['code']='validation'):asserts value {if(!value)throw new BankError(code,message);}
export const bankFailure=(error:unknown):BankResult<never>=>({ok:false,code:error instanceof BankError?error.code:'data',message:error instanceof Error?error.message:'Bank referral data needs review.'});
export const bankRoute=(id:unknown):BankRoute=>{const r=BANK_ROUTES.find(b=>b.id===id);requireBank(r,'Select a supported demo bank route.');return structuredClone(r);};
export const bankMoney=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0;
export function bankAmountInput(n:number|null):string {if(n===null)return '';requireBank(bankMoney(n),'Invalid exact INR amount.');return `${BigInt(n)/100n}.${String(BigInt(n)%100n).padStart(2,'0')}`;}
export function parseBankAmount(text:string):number|null {if(!text.trim())return null;if(!/^\d+(\.\d{1,2})?$/.test(text))return NaN;const [a,b='']=text.split('.'),n=BigInt(a)*100n+BigInt(b.padEnd(2,'0'));return n>0n&&n<=BigInt(Number.MAX_SAFE_INTEGER)?Number(n):NaN;}
export const bankTime=(at:unknown):at is string=>typeof at==='string'&&Number.isFinite(Date.parse(at));
export function bankText(v:unknown,max:number,required=false):string {requireBank(typeof v==='string'&&v.trim().length<=max&&(!required||v.trim().length>0),`Enter ${required?'1–':'no more than '}${max} characters.`);return v.trim();}
export function bankFields(v:unknown,keys:string[]):asserts v is Record<string,unknown>{requireBank(!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k)),'This operation contains unsupported fields.');}
export const bankActor=(s:DemoState):string=>s.workspace.context.mode==='customer'?s.profileId:hasStaffMode(s,'sales')?staffIdentity(s).id:hasStaffMode(s,'finance')?staffIdentity(s).id:'';
export const bankSends:readonly BankAction[]=['submit','authorise-submit','response-submit','response-authorise-submit'];
export const bankCustomerActions:readonly BankAction[]=['authorise','withdraw','authorise-submit','response-authorise','response-withdraw','response-authorise-submit'];
export const routeName=(id:BankRouteId)=>bankRoute(id).name+' · Demo routing';
