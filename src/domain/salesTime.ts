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

export type FollowupStatus='Overdue'|'Due today'|'Scheduled'|'Completed'|'Not scheduled';
export interface CallbackSchedule { nextAt:string|null;nextDate:string|null;completed:boolean }

// Compare at the same minute precision as the editor. Older date-only reminders
// stay due for their whole IST day, without inventing a midnight appointment.
export function followupStatus({nextAt,nextDate,completed}:CallbackSchedule,now=Date.now()):FollowupStatus {
 const day=nextAt?businessDate(nextAt):nextDate;
 if(!day)return completed?'Completed':'Not scheduled';
 const today=businessDate(new Date(now).toISOString());
 if(day<today||nextAt&&Math.floor(Date.parse(nextAt)/60000)<Math.floor(now/60000))return 'Overdue';
 return day===today?'Due today':'Scheduled';
}
export function followupDue(status:FollowupStatus){return status==='Overdue'||status==='Due today';}
