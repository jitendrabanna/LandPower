import { ManagementError } from './managementTypes.ts';
import type { MetricCoverage, ReportRow } from './managementTypes.ts';

export function strictDate(value:string):boolean {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const [y,m,d]=value.split('-').map(Number);if(y<100||y>9998)return false;
  const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d;
}
export function periodBounds(start:string,end:string):[number,number] {
  if(!strictDate(start)||!strictDate(end)||start>end)throw new ManagementError('filter','Enter real IST dates with Start on or before End.');
  return [Date.parse(start+'T00:00:00+05:30'),Date.parse(end+'T00:00:00+05:30')+86400000];
}
export const eventInstant=(value:unknown):number|null=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&strictDate(value.slice(0,10))&&Number.isFinite(Date.parse(value))?Date.parse(value):null;
export function coverage(rows:ReportRow[],field:string):MetricCoverage {
  let total=0n,covered=0;const reasons:Record<string,number>={};
  for(const row of rows){const n=row.cells[field];if(typeof n==='number'&&Number.isSafeInteger(n)&&n>=0){total+=BigInt(n);covered++;}else{const reason=field==='sale'?'Accepted sale evidence unavailable':field==='due'||field==='overdue'||field==='today'?'Due timing unavailable':'Financial evidence unavailable';reasons[reason]=(reasons[reason]??0)+1;}}
  if(total>BigInt(Number.MAX_SAFE_INTEGER))return {eligible:rows.length,covered:0,unavailable:rows.length,sum:null,state:'Unavailable',reasons:{'Aggregate exceeds exact supported range':rows.length}};
  return {eligible:rows.length,covered,unavailable:rows.length-covered,sum:covered||!rows.length?Number(total):null,state:!rows.length?'Empty':!covered?'Unavailable':covered===rows.length?'Complete':'Partial',reasons};
}
export const exactINR=(n:number):string=>{if(!Number.isSafeInteger(n)||n<0)throw new ManagementError('unavailable','Invalid exact INR amount.');return (BigInt(n)/100n).toString()+'.'+(BigInt(n)%100n).toString().padStart(2,'0');};
