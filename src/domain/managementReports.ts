import { REPORTS, reportDefinition } from './managementDefinitions.ts';
import { coverage, eventInstant, periodBounds } from './managementMath.ts';
import { ManagementError } from './managementTypes.ts';
import type { DerivedReport, ManagementSnapshot, ReportKey, ReportQuery, ReportRow } from './managementTypes.ts';

const predicates:Record<ReportKey,string[]>={purchaseRecords:[],inventory:['bookable','conflict'],purchases:['confirmed','financial-covered','financial-issue','settled','outstanding'],enquiries:['converted','open','closed','booking-request','site-request','enquiry'],visits:[],progress:['ready','registered','handed-over','acknowledged','follow-up'],banks:['conflict'],support:['open','awaiting-decision','closed','not-closed'],marketing:[],bookings:[],collections:[],requestActivity:['received','closed','booking-request','site-request','enquiry']};
export function validateManagementQuery(s:ManagementSnapshot,q:ReportQuery):void {
  const keys=['report','venture','search','status','predicate','sort','direction','page','pageSize','start','end'];
  if(!q||Object.keys(q).some(k=>!keys.includes(k))||!REPORTS.some(d=>d.key===q.report)||![q.venture,q.search,q.status,q.predicate,q.sort,q.start,q.end].every(x=>typeof x==='string')||q.search.length>120||q.venture&&!s.ventures.some(v=>v.id===q.venture)||!['asc','desc'].includes(q.direction)||!Number.isSafeInteger(q.page)||q.page<1||![10,25,50].includes(q.pageSize))throw new ManagementError('filter','The report or filters are invalid.');
  const d=reportDefinition(q.report);
  if(q.sort&&!d.columns.some(c=>c.key===q.sort)||q.predicate&&!predicates[q.report].includes(q.predicate)||q.status&&!(q.report==='requestActivity'&&['Received','Closed'].includes(q.status))&&!s.reports[q.report].some(r=>r.cells.status===q.status))throw new ManagementError('filter','The selected report filter is unavailable.');
  if(d.period)periodBounds(q.start,q.end);
}
export const scopedRows=(s:ManagementSnapshot,key:ReportKey,venture:string)=>s.reports[key].filter(r=>!venture||r.ventureId===venture);
export function deriveManagementReport(s:ManagementSnapshot,q:ReportQuery):DerivedReport {
  validateManagementQuery(s,q);const definition=reportDefinition(q.report);
  const scope=scopedRows(s,q.report,q.venture);
  let rows=scope.filter(r=>(!q.status||r.cells.status===q.status)&&(!q.predicate||r.predicates.includes(q.predicate))&&(!q.search||definition.columns.some(c=>String(r.cells[c.key]??'').toLocaleLowerCase('en-IN').includes(q.search.trim().toLocaleLowerCase('en-IN')))));
  const undated=definition.period?rows.filter(r=>eventInstant(r.eventAt)===null).length:0;
  const future=definition.period?rows.filter(r=>{const t=eventInstant(r.eventAt);return t!==null&&t>Date.parse(s.capturedAt);}).length:0;
  if(definition.period){const [start,end]=periodBounds(q.start,q.end);rows=rows.filter(r=>{const t=eventInstant(r.eventAt);return t!==null&&t>=start&&t<end&&t<=Date.parse(s.capturedAt);});}
  rows=[...rows].sort((a,b)=>{const av=a.cells[q.sort],bv=b.cells[q.sort];const order=typeof av==='number'&&typeof bv==='number'?av-bv:String(av??'').localeCompare(String(bv??''),'en',{numeric:true});return (q.direction==='desc'?-order:order)||a.key.localeCompare(b.key,'en');});
  const metrics=Object.fromEntries(definition.columns.filter(c=>c.kind==='money').map(c=>[c.key,coverage(rows,c.key)]));
  const ps=scopedRows(s,'purchases',q.venture);
  return {definition,query:{...q},rows,pageRows:rows.slice((q.page-1)*q.pageSize,q.page*q.pageSize),count:rows.length,metrics,undated,future,excludedPurchases:q.report==='collections'?ps.filter(p=>!p.predicates.includes('financial-covered')).length:0,statuses:[...new Set(scope.map(r=>r.cells.status).filter((x):x is string=>typeof x==='string'))].sort()};
}
export function managementOverview(s:ManagementSnapshot,venture:string){
  if(venture&&!s.ventures.some(v=>v.id===venture))throw new ManagementError('permission','This venture is outside the reporting scope.');
  const ps=scopedRows(s,'purchases',venture),inventory=scopedRows(s,'inventory',venture);
  const financial=ps.filter(p=>p.predicates.includes('financial-covered'));
  const group=(key:ReportKey,field:string)=>{const values=new Map<string,number>();for(const r of scopedRows(s,key,venture)){const label=String(r.cells[field]??'Unavailable');values.set(label,(values.get(label)??0)+1);}return [...values].map(([label,count])=>({label,count}));};
  const count=(key:ReportKey,predicate:string)=>scopedRows(s,key,venture).filter(r=>r.predicates.includes(predicate)).length;
  const marketing=new Map<string,{kind:string;label:string;count:number;linked:number;ventureId:string|null}>();
  for(const r of scopedRows(s,'marketing',venture)){const k=String(r.cells.kind)+':'+r.groupId+':'+r.ventureId;const old=marketing.get(k)??{kind:String(r.cells.kind),label:String(r.cells.source),count:0,linked:0,ventureId:r.ventureId};old.count++;old.linked+=typeof r.cells.linked==='number'?r.cells.linked:0;marketing.set(k,old);}
  return {bookable:inventory.filter(r=>r.cells.bookable==='Yes').length,purchases:ps.length,metrics:Object.fromEntries(['sale','collected','outstanding','due','overdue','today'].map(k=>[k,coverage(ps,k)])),reconciliation:{sale:coverage(financial,'sale'),collected:coverage(financial,'collected'),outstanding:coverage(financial,'outstanding')},inventory:group('inventory','status'),enquiries:group('enquiries','status'),progress:[{label:'Ready',count:count('progress','ready'),predicate:'ready'},{label:'Registration recorded',count:count('progress','registered'),predicate:'registered'},{label:'Staff handover recorded',count:count('progress','handed-over'),predicate:'handed-over'},{label:'Customer acknowledged',count:count('progress','acknowledged'),predicate:'acknowledged'},{label:'Current follow-up needed',count:count('progress','follow-up'),predicate:'follow-up'}],banks:group('banks','status'),support:[{label:'Open work',count:count('support','open'),predicate:'open'},{label:'Awaiting customer decision',count:count('support','awaiting-decision'),predicate:'awaiting-decision'},{label:'Closed',count:count('support','closed'),predicate:'closed'}],marketing:[...marketing.values()],issues:s.issues.filter(i=>!venture||i.ventureId===venture)};
}
/** Detail lookup stays in the selected report population, not a source-module endpoint. */
export function managementDetail(s:ManagementSnapshot,q:ReportQuery,key:string):ReportRow {
  const row=deriveManagementReport(s,q).rows.find(r=>r.key===key);
  if(!row)throw new ManagementError('permission','This row is unavailable in the selected report.');return row;
}

/** Cards and CSV share the same captured request rows and event-date rules. */
export function managementRequests(s:ManagementSnapshot,venture:string){
  const rows=scopedRows(s,'enquiries',venture);
  const count=(predicate:string)=>rows.filter(r=>r.predicates.includes(predicate)).length;
  return {open:count('open'),closed:count('closed'),bookings:count('booking-request'),visits:count('site-request')};
}
export function managementActivity(s:ManagementSnapshot,q:ReportQuery){
  const query=(report:ReportKey)=>({...q,report,search:'',status:'',predicate:'',sort:'',page:1});
  const requests=deriveManagementReport(s,query('requestActivity'));
  const received=requests.rows.filter(r=>r.predicates.includes('received'));
  return {received:received.length,closed:requests.rows.filter(r=>r.predicates.includes('closed')).length,
    bookings:received.filter(r=>r.predicates.includes('booking-request')).length,visits:received.filter(r=>r.predicates.includes('site-request')).length,
    purchases:deriveManagementReport(s,query('bookings')),collections:deriveManagementReport(s,query('collections')),
    undated:requests.undated,future:requests.future};
}
