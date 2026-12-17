import {validContactName} from '../src/domain/salesWorkspace.ts';
import type {PoolClient} from 'pg';
import type {Actor} from './service.ts';
import type {SalesWorkspaceService} from './sales-workspace.ts';
import type {Enquiry} from '../src/domain/salesTypes.ts';
import type {DemoState} from '../src/domain/types.ts';
import type {SalesActivityItem} from '../src/domain/salesWorkspace.ts';
import type {ApprovalQueue,BookingApproval,BookingRevision} from '../src/domain/bookingApprovals.ts';
import {APPROVAL_STATUSES} from '../src/domain/bookingApprovals.ts';
import {plotNumber} from '../src/domain/catalog.ts';
import {offerForPlot,allocated} from '../src/domain/offers.ts';
import {statusFor} from '../src/domain/inventory.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {canonical,exact,fail,internationalPhone,text,uuid} from './security.ts';
import {requestReference} from './request-reference.ts';

const pending=APPROVAL_STATUSES[0],returned=APPROVAL_STATUSES[2];
const stale=()=>fail(409,'The booking request changed. Refresh and review the current revision.','approval_stale');
const unavailable=()=>fail(409,'The plot is no longer available for booking.','approval_unavailable');
const linkedPlot=(s:DemoState,e:Enquiry)=>s.catalog.plots.find(p=>p.ventureId===e.ventureId&&p.id===e.plotId);
function inventory(s:DemoState,e:Enquiry){
 const plot=linkedPlot(s,e);
 if(!plot)return {availability:'Unavailable',eligible:false,plotRevision:0};
 const status=statusFor(plot,s);
 const availability=status==='Available'&&allocated(plot,s.purchases)?'Booked':status;
 const eligible=availability==='Available'&&!plot.sourceMissing&&!!e.bookingRequest&&!e.bookingConfirmed&&
  !e.linkedPurchaseId&&['New','In progress'].includes(e.progress)&&!s.purchases.some(p=>p.enquiryId===e.id);
 return {availability,eligible,plotRevision:plot.revision??0};
}

export async function bookingApproval(db:PoolClient,e:Enquiry,s:DemoState,actor:Actor,writable:boolean):Promise<BookingApproval|undefined>{
 if(!e.bookingRequest||!e.plotId||!e.ventureId)return;
 const {rows}=await db.query(`SELECT b.*,d.decided_at,d.checker_name,d.reason,d.outcome,
   ARRAY(SELECT f.version_id FROM rt_booking_files f WHERE f.reference=b.reference AND f.revision=b.revision) AS versions
   FROM rt_booking_approvals a JOIN rt_booking_submissions b USING(reference)
   LEFT JOIN rt_booking_decisions d USING(reference,revision)
   WHERE a.enquiry_ref=$1 ORDER BY b.revision DESC`,[e.reference]);
 const history:BookingRevision[]=rows.map(r=>({reference:r.reference,revision:r.revision,maker:r.maker_name,
  submittedAt:r.submitted_at.toISOString(),identity:r.identity,remarks:r.remarks,received:r.received,
  venture:r.venture,plot:r.plot_number,funding:r.funding,preferredBank:r.preferred_bank,versions:r.versions,
  status:r.outcome??pending,decision:r.outcome?{at:r.decided_at.toISOString(),checker:r.checker_name,reason:r.reason}:null}));
 const {availability,eligible,plotRevision}=inventory(s,e);
 // Only show real inventory from the confirmed venture, even if it is sparse.
 let nearby:BookingApproval['nearby'];
 if(history[0]?.status==='Approved'&&actor.role==='admin'){
  const plots=s.catalog.plots.filter(p=>p.ventureId===e.ventureId)
   .sort((a,b)=>plotNumber(a).localeCompare(plotNumber(b),'en',{numeric:true}));
  const index=plots.findIndex(p=>p.id===e.plotId);
  const start=Math.max(0,Math.min(index-2,plots.length-5));
  if(index>=0)nearby=plots.slice(start,start+5).map(p=>({id:p.id,number:plotNumber(p),status:statusFor(p,s),selected:p.id===e.plotId}));
 }
 return {history,availability,plotRevision,nearby,
  canSubmit:writable&&actor.role==='sales'&&eligible&&(!history.length||history[0].status===returned),
  canDecide:writable&&actor.role==='admin'&&history[0]?.status===pending&&rows[0].maker!==actor.id};
}

export async function bookingActivity(db:PoolClient,e:Enquiry):Promise<SalesActivityItem[]>{
 if(!e.bookingRequest)return [];
 const {rows}=await db.query(`SELECT s.reference,s.revision,s.id,s.submitted_at,s.maker_name,d.id AS decision,
  d.outcome,d.checker_name,d.decided_at FROM rt_booking_approvals a JOIN rt_booking_submissions s USING(reference)
  LEFT JOIN rt_booking_decisions d USING(reference,revision) WHERE a.enquiry_ref=$1`,[e.reference]);
 const items:SalesActivityItem[]=[];
 for(const r of rows){
  const key={reference:r.reference,revision:r.revision};
  items.push({id:r.id,at:r.submitted_at.toISOString(),actor:r.maker_name,kind:'booking-submitted',booking:{...key,status:pending}});
  if(r.decision)items.push({id:r.decision,at:r.decided_at.toISOString(),actor:r.checker_name,kind:'booking-decided',booking:{...key,status:r.outcome}});
 }
 return items;
}

export class BookingApprovalService {
 readonly sales:SalesWorkspaceService;
 constructor(sales:SalesWorkspaceService){this.sales=sales;}
 async queue(session:string,csrf:string,input:unknown):Promise<ApprovalQueue>{
  const q=exact(input,['status','search','venture','page']),status=q.status??pending;
  const search=text(q.search??'','Search',100,false),venture=text(q.venture??'','Venture',100,false);
  if(!APPROVAL_STATUSES.includes(status as never)||q.page!==undefined&&(!Number.isSafeInteger(q.page)||Number(q.page)<1))
   fail(400,'Choose a valid queue filter.');
  const {service}=this.sales;
  return service.transaction(async db=>{
   const actor=await service.actor(db,session,csrf);
   service.admin(actor);service.moduleAccess(actor,'administration');service.staff(actor);
   // A single statement keeps the queue and KPI totals on the same snapshot.
   const {rows}=await db.query(`SELECT q.*,
    (status=$1 AND ($2='' OR venture_id=$2) AND
     strpos(lower(concat_ws(' ',reference,enquiry_ref,customer,plot_number)),lower($3))>0) AS matches
    FROM rt_booking_queue q ORDER BY submitted_at,reference`,[status,venture,search]);
   const counts=Object.fromEntries(APPROVAL_STATUSES.map(key=>[key,0])) as ApprovalQueue['counts'];
   const ventures=new Map<string,string>();
   for(const r of rows){counts[r.status as keyof typeof counts]++;ventures.set(r.venture_id,r.venture);}
   const matches=rows.filter(r=>r.matches),total=matches.length,pages=Math.max(1,Math.ceil(total/10)),page=Math.min(Number(q.page??1),pages);
   return {counts,ventures:Array.from(ventures,([id,name])=>({id,name})),page,pages,total,
    items:matches.slice((page-1)*10,page*10).map(r=>({reference:r.reference,enquiry:r.enquiry_ref,venture:r.venture,plot:r.plot_number,
     maker:r.maker_name,customer:r.customer,submittedAt:r.submitted_at.toISOString(),status:r.status,revision:r.revision}))};
  });
 }
 async review(session:string,reference:string){
  const {service}=this.sales;
  const ref=await service.transaction(async db=>{
   const actor=await service.actor(db,session);
   service.admin(actor);service.moduleAccess(actor,'administration');
   const r=(await db.query('SELECT enquiry_ref FROM rt_booking_approvals WHERE reference=$1',[text(reference,'Reference',40)])).rows[0];
   if(!r)fail(404,'Booking request unavailable.');
   return r.enquiry_ref as string;
  });
  const detail=await this.sales.detail(session,ref);
  if(detail.approval?.history[0]?.reference!==reference)fail(409,'Booking request unavailable.');
  return detail;
 }
 async change(session:string,csrf:string,input:unknown){
  const b=exact(input,['operationId','reference','action','language','data']);
  const op=uuid(b.operationId),ref=text(b.reference,'Reference',40),action=b.action;
  const submit=action==='submit';
  if(!submit&&action!=='approve'&&action!=='return'&&action!=='reject')fail(400,'Choose a valid booking action.');
  const data=exact(b.data,submit?['booking','revision','expectedRevision','plotRevision','identity','received','remarks']:['booking','revision','plotRevision','remarks']);
  const {sales}=this,{service}=sales;
  const fingerprint=service.secrets.lookup(canonical({bookingApproval:b}));
  return service.transaction(async db=>{
   // Match the operation locks and shared inventory lock used by booking, Sales
   // and inventory edits. Re-read permissions and the actual plot under lock.
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);
   await db.query('SELECT pg_advisory_xact_lock(735104316)');
   const {actor,e,state}=await sales.bind(db,session,ref,csrf);
   if(submit){
    if(actor.role!=='sales')fail(403,'A Sales agent must submit the request.','approval_access');
   }else {service.admin(actor);service.moduleAccess(actor,'administration','change');}
   const replay=await sales.prior(db,op,actor.id,fingerprint,'sales-approvals');
   if(replay)return replay as typeof replay & {booking:string;revision:number};
   const request=e.bookingRequest,plot=linkedPlot(state,e),venture=state.catalog.ventures.find(v=>v.id===e.ventureId);
   if(!request||!plot||!venture) return fail(409,'A booking request linked to a plot is required.','approval_link');
   const root=(await db.query('SELECT * FROM rt_booking_approvals WHERE enquiry_ref=$1',[ref])).rows[0];
   const last=(await db.query('SELECT * FROM rt_booking_queue WHERE enquiry_ref=$1',[ref])).rows[0];
   if((root?.reference??null)!==data.booking||(last?.revision??0)!==data.revision)stale();
   if(root&&(root.source_id!==request.operationId||root.plot_id!==plot.id||root.venture_id!==venture.id||
     root.customer_id!==request.customerId||root.account_id!==request.accountId))stale();
   if(request.identity==='guest'){
    if(e.customerId||request.accountId||request.customerId)stale();
   }else if(!(await db.query(`SELECT 1 FROM rt_customers c JOIN rt_accounts a ON a.customer_id=c.id
    WHERE a.id=$1 AND c.id=$2 AND coalesce(c.source_profile_id,'customer-'||c.id::text)=$3`,
    [request.accountId,request.customerId,e.customerId])).rowCount)stale();
   const {eligible,plotRevision}=inventory(state,e);
   const remarks=text(data.remarks??'','Remarks',1000,false);
   const label=await sales.recorder(db,actor.id);
   let reference:string=root?.reference,revision:number=last?.revision??0;
   if(submit){
    if(last&&last.status!==returned)stale();
    if(!eligible)unavailable();
    if(data.plotRevision!==plotRevision||data.expectedRevision!==await sales.revision(db,e))stale();
    if(data.received!==true)fail(400,'Acknowledge receipt of the booking amount.','approval_receipt');
    const identity=exact(data.identity,['name']);
    const name=text(identity.name,'Customer name',80),mobile=internationalPhone(e.contact.mobile),email=text(e.contact.email??'','Email',120,false);
    if(!validContactName(name)||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'Check the booking identity.','approval_identity');
    if(!root){
     reference=requestReference('BKG',(await db.query("SELECT nextval('rt_booking_reference') AS n")).rows[0].n);
     await db.query(`INSERT INTO rt_booking_approvals(reference,enquiry_ref,source_id,venture_id,plot_id,customer_id,account_id)
      VALUES($1,$2,$3,$4,$5,$6,$7)`,[reference,ref,request.operationId,venture.id,plot.id,request.customerId,request.accountId]);
    }
    revision++;
    await db.query(`INSERT INTO rt_booking_submissions(reference,revision,id,maker,maker_name,identity,received,remarks,venture,plot_number,funding,preferred_bank)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,[reference,revision,op,actor.id,label,{name,mobile,email},data.received,remarks,
     venture.name,plotNumber(plot),request.funding,request.preferredBank?.name??null]);
    await db.query(`INSERT INTO rt_booking_files(reference,revision,version_id)
     SELECT $1,$2,id FROM rt_sales_document_index WHERE enquiry_ref=$3 AND current_version=id`,[reference,revision,ref]);
   }else{
    if(!last||last.status!==pending)stale();
    const {maker,received}=(await db.query('SELECT maker,received FROM rt_booking_submissions WHERE reference=$1 AND revision=$2',[reference,revision])).rows[0];
    if(maker===actor.id)fail(403,'A different administrator must review this submission.','approval_self');
    if(action!=='approve'&&!remarks)fail(400,'Enter a reason for this decision.','approval_reason');
    if(action==='approve'){
     if(!received)fail(409,'Return this submission for receipt acknowledgement.','approval_receipt');
     if(!eligible)unavailable();
     if(plotRevision!==data.plotRevision||last.plot_number!==plotNumber(plot))stale();
    }
    const outcome=action==='approve'?'Approved':action==='return'?returned:'Rejected';
    await db.query(`INSERT INTO rt_booking_decisions(reference,revision,id,maker,checker,checker_name,outcome,reason)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[reference,revision,op,maker,actor.id,label,outcome,remarks]);
    if(action==='approve'){
     await db.query('INSERT INTO rt_confirmed_bookings(reference,revision,venture_id,plot_id) VALUES($1,$2,$3,$4)',[reference,revision,venture.id,plot.id]);
     // Preserve the pre-allocation offer as required by catalog storage. No
     // simulated purchase, finance entry, bank operation or notification.
     const marketing=state.catalog.marketing;
     if(marketing)marketing.protectedOffers[plot.id]=offerForPlot(plot,state.catalog,state.purchases);
     plot.initialStatus='Booked';plot.revision=(plot.revision??0)+1;
     e.bookingConfirmed=true;e.revision++;
     readState(JSON.stringify(state));
     await sales.requests.storeState(db,state);
    }
   }
   const result={id:op,reference:ref,booking:reference,revision};
   await db.query("INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,'sales-approvals',$3,$4)",[op,actor.id,fingerprint,result]);
   await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'booking_'+action,op]);
   return result;
  });
 }
}
