import type { AccountRole } from '../domain/accountAccess.ts';
import type { WorkspaceModule } from '../domain/workspaceModules.ts';
export class HttpError extends Error {
  status:number;
  code?:string;
  field?:string;
  constructor(status:number,message:string,code?:string,field?:string){super(message);this.status=status;this.code=code;this.field=field;}
}
let authEpoch=0;
export const advanceAuthEpoch=()=>{authEpoch++;};
export async function api<T>(path:string,body?:unknown,csrf?:string):Promise<T>{
  const captured=authEpoch,protectedRequest=/^\/(admin|workspace|journey|customers|customer-directory|reservations|outcomes|recover|actions|sales|invitations|gallery)/.test(path);
  let response:Response;
  try{response=await fetch('/api'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json',...(csrf?{'X-CSRF-Token':csrf}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});}
  catch{throw new HttpError(0,'Connection lost. Recover the original request before another save.');}
  let result:unknown;
  try{result=await response.json();}catch{throw new HttpError(503,'The server response could not be confirmed.');}
  if(protectedRequest&&captured!==authEpoch)throw new HttpError(499,'The signed-in account changed. This response was discarded.');
  if(!response.ok){if(protectedRequest&&response.status===401)window.dispatchEvent(new Event('land-power-access-revoked'));const failure=result as {message?:string;code?:string;field?:string};throw new HttpError(response.status,failure.message||'Request could not complete.',failure.code,failure.field);}
  return result as T;
}
export interface ServerCustomer {id:string;name:string;email:string;mobile:string;location:string|null;aadhaarLast4:string|null;panLast4:string|null;emailVerifiedAt?:string|null;phoneVerifiedAt?:string|null;createdAt?:string}
export interface Session {id:string;name:string;role:AccountRole;csrf:string;accessRevision:number;modules:readonly WorkspaceModule[];permissions?:readonly string[];purchaseCount?:number;customer:ServerCustomer|null}
export interface Project {id:string;name:string;location:string;description:string;revision:number}
export interface ServerPlot {id:string;projectId:string;number:string;area:string;pricePaise:string;status:string;revision:number}
export interface Catalogue {projects:Project[];plots:ServerPlot[]}
export interface Reservation {id:string;reference:string;customerId:string;customerName:string;projectName:string;plotNumber:string;pricePaise:string;status:string;createdAt:string}
export const inr=(paise:string)=>{const n=BigInt(paise);return '₹'+new Intl.NumberFormat('en-IN').format(n/100n)+'.'+(n%100n).toString().padStart(2,'0');};
export const when=(value:string)=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(value))+' IST';
