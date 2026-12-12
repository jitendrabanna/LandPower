import {workspaceBusiness} from './whatsapp-workspace.ts';
import type { PoolClient } from 'pg';
import type { DatabaseService } from './service.ts';
import { canonical, exact, fail, hash, text, uuid } from './security.ts';
import { newState, confirmBooking } from '../src/domain/booking.ts';
import { statusFor } from '../src/domain/inventory.ts';
import { quoteFor } from '../src/domain/quote.ts';
import { allocated, offerForPlot, currentPrice } from '../src/domain/offers.ts';
import { activePlans, bookingPlan, planSelection } from '../src/domain/paymentPlans.ts';
import { collectionProjection, paymentPreview, rememberPayment, applyInstalment, clearRecovery, receiptProjection } from '../src/domain/collections.ts';
import { applyDocument, caseView } from '../src/domain/documents.ts';
import { listSupportCategories, listSupportRequests, narrowRegistration } from '../src/domain/supportReads.ts';
import { applySupport } from '../src/domain/supportMutations.ts';
import { validatedPurchaseBankStatuses } from '../src/domain/registrationPurchaseContext.ts';
import type { DemoState, ProfileId } from '../src/domain/types.ts';
import type { SupportInvocation } from '../src/domain/supportTypes.ts';
import { eligiblePromotion } from '../src/domain/campaignPromotion.ts';
import { applySales, customerEnquiry } from '../src/domain/sales.ts';

import { publicPlot, projectBrowse } from './public-plots.ts';
export { publicPlot } from './public-plots.ts';
export class JourneyService {
  service:DatabaseService;
  readonly fixtureTransactions:boolean;
  constructor(service:DatabaseService,fixtureTransactions=false){
    // No request parameter or runtime environment flag can enable simulated money.
    // Legacy transaction tests opt in only against a dedicated loopback test database.
    if(fixtureTransactions){const url=new URL(service.pool.options.connectionString!);
      if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!/^\/radiant_(?:access_)?test_[a-f\d]{16}$/.test(url.pathname))throw Error('Simulated transactions require an isolated local test database.');}
    this.service=service;this.fixtureTransactions=fixtureTransactions;
  }
  requireTransactions(){if(!this.fixtureTransactions)fail(409,'Use Book Plot to send a booking request. Sales will arrange the booking formalities.');}
  async state(db:PoolClient,lock=false):Promise<DemoState>{const row=(await db.query('SELECT state FROM rt_demo_journey WHERE id=1'+(lock?' FOR UPDATE':''))).rows[0];return row?row.state as DemoState:newState('river-oaks-server-demo-v1');}
  async bind(db:PoolClient,session:string,csrf?:string){
    const a=await this.service.actor(db,session,csrf);if(a.role!=='customer'||!a.customer_id)fail(403,'Sign in with your own customer account.');
    const customer=(await db.query('SELECT id,name,email,mobile,aadhaar_last4,aadhaar_lookup,pan_last4 FROM rt_current_customer_contacts WHERE id=$1',[a.customer_id])).rows[0];
    return {actor:a,customer,profileId:(a.source_profile_id??'customer-'+a.customer_id) as ProfileId};
  }
  customerState(s:DemoState,b:Awaited<ReturnType<JourneyService['bind']>>){
    s.profileId=b.profileId;s.workspace.context={...s.workspace.context,mode:'customer'};
    const profile={id:b.profileId,name:b.customer.name,email:b.customer.email,mobile:b.customer.mobile};
    s.profiles=[...s.profiles.filter(p=>p.id!==b.profileId),profile];
    // Reuse the already-stored masked identity; never copy raw identity values into demo state.
    if(!b.actor.source_profile_id||b.customer.aadhaar_last4&&b.customer.aadhaar_lookup)s.customerDirectory!.identities=s.customerDirectory!.identities.filter(i=>i.profileId!==b.profileId);
    if(b.customer.aadhaar_last4&&b.customer.aadhaar_lookup)s.customerDirectory!.identities.push({profileId:b.profileId,aadhaarLast4:b.customer.aadhaar_last4,aadhaarDigest:b.customer.aadhaar_lookup,panLast4:null,panDigest:null});return s;
  }
  async venture(id:string){if(!['grove','meadows'].includes(id))fail(404,'Project not found.');return this.service.transaction(async db=>{
    const s=await this.state(db);try{return projectBrowse(s,id);}catch{return fail(503,'Current venture inventory is unavailable. Please retry.');}
  });}
  async quote(session:string,plotId:string,planId?:string,ventureId='grove'){if(ventureId!=='grove')fail(400,'This plot does not belong to the supported booking venture.');return this.service.transaction(async db=>{
    const b=await this.bind(db,session);this.requireTransactions();const s=this.customerState(await this.state(db),b),p=s.catalog.plots.find(p=>p.id===plotId&&p.ventureId==='grove');if(!p)fail(404,'Plot not found.');
    if(statusFor(p!,s)!=='Available'||allocated(p!,s.purchases))fail(409,'This plot is no longer available. Return to browsing and refresh.');
    const plot=p!,price=currentPrice(plot,s),plan=bookingPlan(planSelection(s,plot.ventureId,price,planId));
    return {plot:publicPlot(plot,statusFor(plot,s)),venture:s.catalog.ventures.find(v=>v.id===plot.ventureId),price,offer:offerForPlot(plot,s.catalog,s.purchases),quote:hash(canonical({terms:quoteFor(plot,s),plan})),plan,plans:activePlans(s,plot.ventureId),customer:{name:b.customer.name,email:b.customer.email,mobile:b.customer.mobile,aadhaarLast4:s.customerDirectory?.identities.find(i=>i.profileId===b.profileId)?.aadhaarLast4??null}};
  });}
  async account(session:string,purchaseId?:string){return this.service.transaction(async db=>{
    const b=await this.bind(db,session),s=this.customerState(await this.state(db),b),purchases=s.purchases.filter(p=>p.profileId===b.profileId);
    if(purchaseId&&!purchases.some(p=>p.id===purchaseId))fail(404,'Purchase not found for this account.');
    return {purchases:purchases.map(p=>({...p,plot:publicPlot(p.plot)})),details:(purchaseId?purchases.filter(p=>p.id===purchaseId):purchases).map(p=>{
      const financial=collectionProjection(s,p.id),documents=s.documents.cases.filter(c=>c.bookingId===p.id).map(c=>caseView(s,c.id));
      let payable=null;try{payable=paymentPreview(s,p.id);}catch{/* No eligible instalment. */}
      return {id:p.id,financial,documents,payable,support:listSupportRequests(s,p.id),registration:narrowRegistration(s,p.id,documents.every(d=>d.readiness.label==='Ready for demo')&&financial.financial?.outstanding===0,new Date().toISOString()),assistance:validatedPurchaseBankStatuses(s,p),receipts:(s.collections?.receipts??[]).filter(r=>r.bookingId===p.id).map(r=>receiptProjection(s,p.id,r.id))};
    }),categories:listSupportCategories(s),enquiries:s.sales.enquiries.filter(e=>e.customerId===b.profileId).flatMap(e=>{const view=customerEnquiry(s,e.id);return view.ok?[view.value]:[];})};
  });}
  async change(session:string,csrf:string,input:unknown){
    const body=exact(input,['operationId','action','data']),operation=uuid(body.operationId),action=text(body.action,'Action',40),fingerprint=this.service.secrets.lookup(canonical(body));
    return this.service.transaction(async db=>{
      const b=await this.bind(db,session,csrf);await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[operation]);
      const prior=(await db.query('SELECT actor_id,fingerprint,result FROM rt_operations WHERE id=$1',[operation])).rows[0];
      if(prior){if(prior.actor_id!==b.actor.id||prior.fingerprint!==fingerprint)fail(409,'This operation was already used or cancelled.');return prior.result;}
      if(action==='book'||action==='pay')this.requireTransactions();
      await db.query("SELECT pg_advisory_xact_lock(735104316)");
      let s=this.customerState(await this.state(db,true),b);const notificationBefore=structuredClone(s);let result:unknown;
      const requestId='REQ-'+operation;
      if(action==='book'){
        if(!s.customerDirectory?.identities.some(i=>i.profileId===b.profileId))fail(400,'Booking identity information has not been supplied. Contact the team before booking; your account and enquiries remain available.');
        const d=exact(body.data,['plotId','quote','planId','businessDate','funding','bank','acknowledge']);
        if(d.acknowledge!==true)fail(400,'Review and accept the simulated booking terms.');
        const p=s.catalog.plots.find(p=>p.id===d.plotId&&p.ventureId==='grove');if(!p||statusFor(p,s)!=='Available')fail(409,'This plot is no longer available. Review another plot.');
        const plan=bookingPlan(planSelection(s,p!.ventureId,currentPrice(p!,s),typeof d.planId==='string'?d.planId:undefined));
        if(d.quote!==hash(canonical({terms:quoteFor(p!,s),plan})))fail(409,'The quote or payment plan changed. Review the latest terms before confirming.');
        if(d.businessDate!==plan.businessDate)fail(409,'Payment dates changed. Review the current schedule.');
        if(!['self','bank'].includes(String(d.funding))||d.funding==='bank'&&!s.catalog.banks.includes(d.bank as never))fail(400,'Choose a supported funding option.');
        const booked=confirmBooking(s,{requestId,generation:s.generation,contextEpoch:s.workspace.context.epoch,profileId:b.profileId,ventureId:p!.ventureId,plotId:p!.id,quote:quoteFor(p!,s),paymentPlan:plan,customer:{name:b.customer.name,email:b.customer.email,mobile:b.customer.mobile},funding:d.funding as 'self'|'bank',bank:(d.bank??s.catalog.banks[0]) as 'Demo Bank A'});
        if(booked.error)fail(409,booked.error);s=booked.state;result={purchaseId:booked.purchase!.id};
      }else if(action==='enquiry'){
        const d=exact(body.data,['action','plotId','enquiryId','expectedRevision','message','campaignId']);
        if(d.action!=='create'&&d.action!=='message')fail(403,'This enquiry action is unavailable to customers.');
        if(d.action==='message'&&!s.sales.enquiries.some(e=>e.id===d.enquiryId&&e.customerId===b.profileId))fail(404,'Enquiry not found for this account.');
        if(d.plotId!=null&&!s.catalog.plots.some(p=>p.id===d.plotId&&p.ventureId==='grove'))fail(400,'Choose a River Oaks plot.');
        if(d.plotId!=null&&s.catalog.plots.some(p=>p.id===d.plotId&&p.sourceMissing))fail(400,'This plot needs inventory verification.');
        if(d.campaignId!=null){const campaign=s.catalog.marketing?.campaigns.find(c=>c.id===d.campaignId&&c.ventureId==='grove');if(!campaign||!eligiblePromotion(s,campaign))fail(409,'This offer is no longer available. Continue without the offer.');}
        const changed=applySales(s,{requestId,generation:s.generation,actorId:b.profileId,contextEpoch:s.workspace.context.epoch,action:d.action as 'create'|'message',enquiryId:typeof d.enquiryId==='string'?d.enquiryId:undefined,expectedRevision:typeof d.expectedRevision==='number'?d.expectedRevision:undefined,fields:d.action==='create'?{customerId:b.profileId,ventureId:'grove',plotId:d.plotId??null,...(d.campaignId?{campaignId:d.campaignId}:{}),contact:{name:b.customer.name,email:b.customer.email,mobile:b.customer.mobile},message:d.message}:{message:d.message}});
        if(!changed.result.ok)fail(409,changed.result.message);s=changed.state;result=changed.result.ok?changed.result.value:{};
      }else{
        const d=exact(body.data,action==='pay'?['purchaseId','review']:action==='document'?['purchaseId','caseId','expectedRevision','itemId','sampleAssetId']:['purchaseId','action','target','expected','fields']);
        const p=s.purchases.find(p=>p.id===d.purchaseId&&p.profileId===b.profileId);if(!p)fail(404,'Purchase not found for this account.');
        if(action==='pay'){
          const preview=paymentPreview(s,p!.id);if(canonical(d.review)!==canonical(preview.intent))fail(409,'The payable amount changed. Review the current instalment.');
          const req={intent:{...preview.intent,requestId},contextEpoch:s.workspace.context.epoch};const paid=applyInstalment(rememberPayment(s,req),req);
          if(!paid.result.ok)fail(409,paid.result.message);s=clearRecovery(paid.state,req);result=paid.result;
        }else if(action==='document'){
          if(!s.documents.cases.some(c=>c.id===d.caseId&&c.bookingId===p!.id))fail(404,'Document case not found.');
          const doc=applyDocument(s,{requestId,generation:s.generation,actorId:b.profileId,contextEpoch:s.workspace.context.epoch,action:'submit',caseId:String(d.caseId),expectedRevision:Number(d.expectedRevision),fields:{itemId:d.itemId,sampleAssetId:d.sampleAssetId}});
          if(!doc.result.ok)fail(409,doc.result.message);s=doc.state;result=doc.result;
        }else if(action==='support'){
          if(!['request-create','reply','reopen','close'].includes(String(d.action)))fail(403,'This support action is unavailable to customers.');
          const target=exact(d.target,['requestId','categoryId']);
          const support=applySupport(s,{operationId:requestId,generation:s.generation,actorId:b.profileId,role:'customer',contextEpoch:s.workspace.context.epoch,action:d.action as SupportInvocation['action'],target:{...target,bookingId:p!.id},expected:d.expected,fields:d.fields} as SupportInvocation,new Date().toISOString());
          if(!support.result.ok)fail(409,support.result.message);s=support.state;result=support.result;
        }else fail(404,'Customer action not found.');
      }
      const data=body.data as Record<string,unknown>,value=result as {enquiryId?:string;purchaseId?:string};
      if(action==='enquiry'){const e=s.sales.enquiries.find(e=>e.id===value.enquiryId);if(e&&(!(result as {unchanged?:boolean;duplicate?:boolean}).unchanged&&!(result as {duplicate?:boolean}).duplicate))await this.service.business(db,{operationId:operation,type:data.action==='create'?'enquiry_received':'customer_message',entity:'enquiry',entityId:e.id,reference:e.reference,revision:e.revision,actorId:b.actor.id,ventureId:e.ventureId,plotId:e.plotId});}
      else if(action==='book'||action==='pay'){const p=s.purchases.find(p=>p.id===(value.purchaseId??data.purchaseId));if(p)await this.service.business(db,{operationId:operation,type:action==='book'?'booking_progress':'payment_status',entity:'purchase',entityId:p.id,actorId:b.actor.id,ventureId:p.ventureId,plotId:p.plot.id});}
      else {const event=workspaceBusiness(notificationBefore,s,action==='document'?'documents':action,action==='document'?{action:'submit',caseId:data.caseId}:data,result,b.actor.id,operation);if(event)await this.service.business(db,event);}
      await db.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state,revision=rt_demo_journey.revision+1',[JSON.stringify(s)]);
      await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[operation,b.actor.id,'journey',fingerprint,JSON.stringify(result)]);
      await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[b.actor.id,'demo_'+action,operation]);return result;
    });
  }
}
