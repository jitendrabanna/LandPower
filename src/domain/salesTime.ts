/** Inputs are business-local IST, never interpreted in the browser's timezone. */
export function istTimestamp(input:string):string|null {
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input))return null;
  const time=Date.parse(`${input}:00+05:30`);
  if(!Number.isFinite(time))return null;
  const iso=new Date(time).toISOString();
  return istInput(iso)===input?iso:null;
}
export function istInput(timestamp:string):string {return new Date(Date.parse(timestamp)+330*60000).toISOString().slice(0,16);}
export function businessDate(now=new Date().toISOString()):string {return istInput(now).slice(0,10);}
export function validBusinessDate(value:string):boolean {return /^\d{4}-\d{2}-\d{2}$/.test(value)&&istTimestamp(`${value}T00:00`)!==null;}
export function visitTime(timestamp:string):string {return new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}).format(new Date(timestamp))+' IST';}
