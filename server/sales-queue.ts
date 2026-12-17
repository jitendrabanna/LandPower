import type {PoolClient} from 'pg';
import type {Enquiry} from '../src/domain/salesTypes.ts';
import {PAGE_SIZES} from '../src/domain/pagination.ts';
import {SALES_PROGRESS,SALES_QUICK,SALES_TYPES} from '../src/domain/salesWorkspace.ts';
import type {SalesQuery,SalesType} from '../src/domain/salesWorkspace.ts';
import {exact,fail,text} from './security.ts';

function choice<T extends string>(value:unknown,choices:readonly T[]):T|''{
 if(value===undefined||value==='')return '';
 if(typeof value!=='string'||!choices.includes(value as T))fail(400,'Choose a valid queue filter.','sales_invalid');
 return value as T;
}
function positive(value:unknown){
 if(!/^[1-9]\d*$/.test(String(value))||!['number','string'].includes(typeof value)||!Number.isSafeInteger(Number(value)))
  fail(400,'Choose a valid page.','sales_invalid');
 return Number(value);
}
export function queueQuery(input:unknown,post:boolean){
 const q=exact(input,['q','progress','venture','type','mine','quick','page','size',...(post?[]:['due','before'])]);
 // Legacy GET callers use a backwards boundary of 20. Numbered requests and POST use 10.
 const numbered=post||['page','size','type','mine','quick'].some(k=>k in q);
 const page=q.page===undefined?1:positive(q.page),size=q.size===undefined?10:positive(q.size);
 if(!PAGE_SIZES.some(n=>n===size)||numbered&&q.before!==undefined||
    q.before!==undefined&&!(typeof q.before==='number'||typeof q.before==='string'&&/^\d+$/.test(q.before))||
    q.mine!==undefined&&typeof q.mine!=='boolean'&&(post||!['true','false'].includes(q.mine as string)))
  fail(400,'Choose valid queue filters.','sales_invalid');
 const filters:SalesQuery={
  page,size:numbered?size:20,q:text(q.q===undefined?'':q.q,'Search',100,false).toLowerCase(),
  venture:text(q.venture===undefined?'':q.venture,'Venture',140,false),
  progress:choice(q.progress,SALES_PROGRESS),type:choice(q.type,Object.keys(SALES_TYPES) as SalesType[]),
  mine:q.mine===true||q.mine==='true',quick:choice(q.quick,SALES_QUICK)
 };
 const due=choice(q.due,['true','false'])==='true';
 if(due&&filters.quick)fail(400,'Choose one quick filter.','sales_invalid');
 return {...filters,numbered,before:q.before,due};
}

export function matchesSearch(query:string){
 const phone=/^\+?[\d ()-]+$/.test(query)?query.replace(/\D/g,''):'';
 return (e:Enquiry)=>!query||[e.reference,e.contact.name,e.contact.email,e.contact.mobile,e.context.venture]
  .some(v=>v.toLowerCase().includes(query))||!!phone&&e.contact.mobile.replace(/\D/g,'').includes(phone);
}

// A later visit, purchase or confirmation says nothing about the original request.
export function originalType(e:Enquiry):SalesType|null{
 if(e.bookingRequest?.intent==='booking-request')return 'booking-request';
 if(e.siteVisitRequest?.type==='Site Visit')return 'site-visit';
 if(e.publicEnquiry?.type==='General enquiry')return 'general';
 return null;
}

export async function enquiryTypes(db:PoolClient,enquiries:Enquiry[]){
 const types=new Map(enquiries.map(e=>[e.id,originalType(e)]));
 const legacy=enquiries.filter(e=>!types.get(e.id)&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(e.messages[0].id));
 if(!legacy.length)return types;
 // The receipt's operation ID is also the first message ID. Require BOTH keys and
 // a single originating type so a reused reference cannot classify another enquiry.
 const {rows}=await db.query<{reference:string;kind:SalesType}>(`
  WITH candidates AS (SELECT * FROM unnest($1::uuid[],$2::text[]) AS c(id,reference)),
  receipts AS (
   SELECT id,result->>'reference' AS reference,'booking-request' AS kind FROM rt_operations WHERE action='booking-request'
   UNION ALL SELECT id,result->>'reference','booking-request' FROM rt_guest_booking_requests
   UNION ALL SELECT id,reference,'site-visit' FROM rt_site_visit_requests
   UNION ALL SELECT id,reference,'general' FROM rt_public_enquiry_requests
  )
  SELECT reference,min(kind) AS kind FROM candidates JOIN receipts USING(id,reference)
  GROUP BY reference HAVING count(DISTINCT kind)=1`,[legacy.map(e=>e.messages[0].id),legacy.map(e=>e.reference)]);
 for(const row of rows)types.set(row.reference,row.kind);
 return types;
}
