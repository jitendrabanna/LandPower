export class HttpError extends Error {
  status:number;
  constructor(status:number,message:string){super(message);this.status=status;}
}
export async function api<T>(path:string,body?:unknown,csrf?:string):Promise<T>{
  let response:Response;
  try{response=await fetch('/api'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json',...(csrf?{'X-CSRF-Token':csrf}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});}
  catch{throw new HttpError(0,'Connection lost. Recover the original request before another save.');}
  let result:unknown;
  try{result=await response.json();}catch{throw new HttpError(503,'The server response could not be confirmed.');}
  if(!response.ok)throw new HttpError(response.status,(result as {message?:string}).message||'Request could not complete.');
  return result as T;
}
export interface ServerCustomer {id:string;name:string;email:string;mobile:string;aadhaarLast4:string;panLast4:string|null}
export interface Session {id:string;name:string;role:'admin'|'sales'|'customer'|'marketing';csrf:string;customer:ServerCustomer|null}
export interface Project {id:string;name:string;location:string;description:string;revision:number}
export interface ServerPlot {id:string;projectId:string;number:string;area:string;pricePaise:string;status:string;revision:number}
export interface Catalogue {projects:Project[];plots:ServerPlot[]}
export interface Reservation {id:string;reference:string;customerId:string;customerName:string;projectName:string;plotNumber:string;pricePaise:string;status:string;createdAt:string}
export const inr=(paise:string)=>{const n=BigInt(paise);return '₹'+new Intl.NumberFormat('en-IN').format(n/100n)+'.'+(n%100n).toString().padStart(2,'0');};
export const when=(value:string)=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(value))+' IST';
