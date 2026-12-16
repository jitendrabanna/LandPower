import {requestReference} from './request-reference.ts';
import {requireCustomerAccess} from './customer-access.ts';
import {validateCustomerRequest,RequestFieldError} from '../src/domain/customerRequest.ts';
import {botCheckpoint} from './bot-protection.ts';
import {recordReferenceSms} from './reference-sms.ts';
import type {PoolClient} from 'pg';
import type {DatabaseService} from './service.ts';
import {JourneyService} from './journey.ts';
import {canonical,exact,fail,internationalPhone,text,uuid} from './security.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {statusFor} from '../src/domain/inventory.ts';
import {allocated,campaignsIn,offerForPlot} from '../src/domain/offers.ts';
import {eligiblePromotion} from '../src/domain/campaignPromotion.ts';
import {BOOKING_REQUEST_BANKS} from '../src/domain/bankShared.ts';
import {plotNumber} from '../src/domain/catalog.ts';
import {publicPlot,PUBLIC_BROWSE_VENTURES} from './public-plots.ts';
import {websiteText} from '../src/domain/websitePresentation.ts';
import {safeSourceRoute} from '../src/domain/siteVisitRequest.ts';
import {publicText} from '../src/domain/publicLocale.ts';
import type {HeaderLocale} from '../src/domain/headerLocale.ts';
import type {DemoState,Plot,ProfileId} from '../src/domain/types.ts';
import type {Enquiry} from '../src/domain/salesTypes.ts';
import type {BookingRequestContext,BookingRequestReceipt,DisplayPlot,RequestCampaign,RequestFunding} from '../src/domain/bookingRequest.ts';
import {persistSalesEnquiry} from './site-visits.ts';

export function displayPlot(plot:Plot):DisplayPlot {
  const p=publicPlot(plot);
  return {id:p.id,ventureId:p.ventureId,number:p.number,area:p.area,dimensions:p.dimensions,
    facing:p.facing,road:p.road,initialStatus:p.initialStatus,revision:p.revision,
    ...(p.survey?{survey:p.survey}:{}),
    ...(p.measurementsPending?{measurementsPending:true}:{}),
    ...(p.sourceMissing?{sourceMissing:p.sourceMissing}:{}),...(p.sourceRecord?{sourceRecord:p.sourceRecord}:{}),
    ...(p.sitePlan?{sitePlan:p.sitePlan}:{}),...(p.restrictionReason?{restrictionReason:p.restrictionReason,bankAvailability:p.bankAvailability}:{})};
}
/** Resolve eligibility from the existing catalogue rules, never attribution or client percentages.
 * Legacy migrated offers keep their original provenance and are not public commercial evidence.
 */
export function requestCampaign(state:DemoState,plot:Plot):RequestCampaign|null {
  try {
    if(statusFor(plot,state)!=='Available'||allocated(plot,state.purchases)||plot.sourceMissing)return null;
    const offer=offerForPlot(plot,state.catalog,state.purchases);
    const c=campaignsIn(state.catalog).find(c=>c.id===offer.campaignId&&c.ventureId===plot.ventureId);
    if(!c||c.kind==='membership'||c.legacyOfferId||!eligiblePromotion(state,c))return null;
    const percentage=(c.discountBasisPoints??0)/100;
    return percentage>0&&percentage<=100?{id:c.id,revision:c.revision,percentage}:null;
  }catch{return null;}
}
export class BookingRequestService {
  readonly service:DatabaseService;
  constructor(service:DatabaseService){this.service=service;}
  async customer(db:PoolClient,session:string,csrf?:string){
    const actor=await this.service.actor(db,session,csrf);
    if(actor.role!=='customer'||!actor.customer_id)fail(403,'Use your customer account to send a booking request.','booking_customer');
    const customer=(await db.query('SELECT id,name,email,mobile,source_profile_id FROM rt_current_customer_contacts WHERE id=$1',[actor.customer_id])).rows[0];
    if(!customer)fail(403,'Your customer details are unavailable.','booking_customer');
    return {actor,customer};
  }
  contextFor(state:DemoState,customer:{name:string;email:string;mobile:string},ventureId:string,plotId:string):BookingRequestContext {
    const venture=state.catalog.ventures.find(v=>v.id===ventureId&&PUBLIC_BROWSE_VENTURES.includes(v.id));
    const plot=state.catalog.plots.find(p=>p.id===plotId&&p.ventureId===venture?.id);
    if(!venture||!plot)fail(404,'The selected plot is unavailable. Return to the layout to choose a plot.','booking_plot');
    const status=allocated(plot!,state.purchases)&&statusFor(plot!,state)==='Available'?'Booked':statusFor(plot!,state);
    const eligible=status==='Available'&&!plot!.sourceMissing&&!allocated(plot!,state.purchases);
    const campaign=requestCampaign(state,plot!);
    const safePlot=displayPlot(plot!);
    const contextToken=this.service.secrets.lookup(canonical({ventureId,plot:safePlot,status,eligible,campaign,banks:BOOKING_REQUEST_BANKS}));
    return {venture:{id:venture!.id,name:websiteText(venture!.name),location:venture!.portfolioLocation??venture!.location},plot:safePlot,status,eligible,
      customer:{name:customer.name,email:customer.email,mobile:customer.mobile},missingContact:customer.mobile?null:'mobile',
      banks:structuredClone(BOOKING_REQUEST_BANKS),campaign,contextToken};
  }
  async context(session:string,ventureId:string,plotId:string){return this.service.transaction(async db=>{
    const {customer}=await this.customer(db,session);
    const state=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
    return this.contextFor(state,customer,ventureId,plotId);
  });}
  async guestContext(ventureId:string,plotId:string){return this.service.transaction(async db=>{
    await requireCustomerAccess(db,false,true);
    const state=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
    const {customer: _customer,missingContact: _missingContact,...context}=this.contextFor(state,{name:'',email:'',mobile:''},ventureId,plotId);
    void _customer;void _missingContact;return context;
  });}
  async submitGuest(input:unknown,address:string){return this.submit('', '',input,address,true);}
  async submit(session:string,csrf:string,input:unknown,address:string,guest=false):Promise<BookingRequestReceipt>{
    const b=exact(input,['operationId','ventureId','plotId','funding','bankId','contextToken','language','sourceRoute','campaignId',...(guest?['name','mobile','email','callingCode']:['contact'])]);
    const operationId=uuid(b.operationId),ventureId=text(b.ventureId,'Venture',100),plotId=text(b.plotId,'Plot',140);
    if(typeof b.funding!=='string'||!['own','bank'].includes(b.funding))fail(400,'Choose Own funds or Bank assistance.','booking_funding');
    const funding=b.funding as RequestFunding;
    if(funding==='own'&&b.bankId!==undefined)fail(400,'Own funds cannot include a bank preference.','booking_bank');
    const bank=!guest&&funding==='bank'?BOOKING_REQUEST_BANKS.find(bank=>bank.id===b.bankId):null;
    if(!guest&&funding==='bank'&&!bank)fail(400,'Choose an available preferred bank.','booking_bank');
    if(typeof b.language!=='string'||!['en','te','hi','or'].includes(b.language))fail(400,'Choose a supported language.','booking_language');
    const language=b.language as HeaderLocale,contextToken=text(b.contextToken,'Current plot context',100);
    const sourceRoute=safeSourceRoute(b.sourceRoute),campaignId=b.campaignId===undefined?null:text(b.campaignId,'Source campaign',100);
    if(guest&&b.bankId!==undefined)fail(400,'Bank selection is unavailable for guest requests.','booking_bank');
    if(guest){try{validateCustomerRequest({...b,requestVersion:2,identity:'guest',remarks:''},'enquiry','0000-01-01');}catch(e){if(e instanceof RequestFieldError)fail(400,e.message,e.code,e.field);throw e;}}
    const guestContact=guest?{name:text(b.name,'Full name',80),email:text(b.email??'','Email',120,false),mobile:internationalPhone(b.mobile),source_profile_id:null,id:null}:null;
    const contact=b.contact===undefined?null:exact(b.contact,['mobile']);
    const mobile=contact?internationalPhone(contact.mobile):null;
    const material={operationId,ventureId,plotId,funding,bankId:bank?.id??null,contextToken,language,sourceRoute,campaignId,mobile,...(guest?{guestContact,callingCode:b.callingCode}:{})};
    const fingerprint=this.service.secrets.lookup(canonical(material));
    await this.service.limit('booking-request:'+address,20);
    return this.service.transaction(async db=>{
      const {actor,customer}=guest?{actor:null,customer:guestContact!}:await this.customer(db,session,csrf);
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[operationId]);
      // A prior exact accepted request remains recoverable even after a mode change.
      const guestPrior=guest?(await db.query('SELECT fingerprint,result FROM rt_guest_booking_requests WHERE id=$1',[operationId])).rows[0]:null;
      if(guestPrior){if(guestPrior.fingerprint!==fingerprint)fail(409,'Retry the original unchanged request.','booking_identity');return guestPrior.result;}
      if(guest){
        const accountPrior=(await db.query('SELECT action FROM rt_operations WHERE id=$1',[operationId])).rows[0];
        if(accountPrior?.action==='booking-request')fail(409,'A booking request was already received. Contact Sales for follow-up.','booking_already_received');
        if(accountPrior&&accountPrior.action!=='cancelled')fail(409,'Recover the earlier request before continuing.','booking_identity');
        await requireCustomerAccess(db,false,true);
      }
      if(!guest&&(await db.query('SELECT 1 FROM rt_guest_booking_requests WHERE id=$1',[operationId])).rowCount)fail(409,'A booking request was already received. Contact Sales for follow-up.','booking_already_received');
      const prior=!guest?(await db.query('SELECT actor_id,action,fingerprint,result FROM rt_operations WHERE id=$1',[operationId])).rows[0]:null;
      if(prior){
        if(prior.actor_id!==actor!.id)fail(403,'This request belongs to a different account.','booking_owner');
        if(prior.action==='cancelled')fail(409,'The previous attempt was cancelled. Review the plot and try again.','booking_cancelled');
        if(prior.action!=='booking-request'||prior.fingerprint!==fingerprint)fail(409,'Retry the original unchanged request.','booking_identity');
        return prior.result as BookingRequestReceipt;
      }
      await db.query('SELECT pg_advisory_xact_lock(735104316)');
      const state=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
      const context=this.contextFor(state,customer,ventureId,plotId);
      if(!context.eligible)fail(409,'This plot is no longer available for a booking request.','booking_unavailable');
      if(context.contextToken!==contextToken)fail(409,'Plot or campaign details changed. Review the updated details and confirm again.','booking_context_changed');
      if(customer.mobile&&mobile)fail(400,'Use the contact details already linked to your account.','booking_contact');
      const actualMobile=internationalPhone(customer.mobile||mobile);
      const attribution=campaignId?campaignsIn(state.catalog).find(c=>c.id===campaignId&&c.ventureId===ventureId):null;
      if(campaignId&&!attribution)fail(400,'The source campaign does not belong to this venture.','booking_attribution');
      const profileId=guest?null:(customer.source_profile_id??'customer-'+customer.id) as ProfileId;
      if(profileId&&!state.profiles.some(p=>p.id===profileId))state.profiles.push({id:profileId,name:customer.name,email:customer.email,mobile:actualMobile});
      const at=new Date().toISOString(),id=requestReference('ENQ',++state.sales.sequence);
      const receipt:BookingRequestReceipt={reference:id,status:'New',submittedAt:at,venture:{id:context.venture.id,name:context.venture.name},
        plot:{id:plotId,number:plotNumber(context.plot as Plot)},funding,preferredBank:bank?{...bank}:null,campaign:context.campaign,language};
      const enquiry:Enquiry={id,reference:id,revision:0,customerId:profileId,ventureId:context.venture.id,plotId,
        contact:{name:customer.name,email:customer.email,mobile:actualMobile},context:{venture:context.venture.name,location:state.catalog.ventures.find(v=>v.id===ventureId)!.location,plot:receipt.plot.number},createdAt:at,
        source:{channel:'Customer website',campaign:attribution?{id:attribution.id,revision:attribution.revision,title:websiteText(attribution.title)}:null},
        bookingRequest:{version:1,intent:'booking-request',operationId,...(guest?{identity:'guest' as const}:{}),accountId:actor?.id??null,customerId:guest?null:customer.id,
          funding,preferredBank:receipt.preferredBank,campaign:receipt.campaign,language,sourceRoute,queue:'Unassigned Sales',
          notification:{id:'booking-request:'+operationId,channel:'sms',state:'recorded',template:'booking-request-v1',language,
            body:publicText(language,'Land Power: Your request for {venture}, Plot {plotNumber}, has been received. Reference: {reference}. Our Sales team will contact you about the next steps.',{venture:context.venture.name,plotNumber:receipt.plot.number,reference:id})}},
        progress:'New',messages:[{id:operationId,at,text:publicText(language,'Booking request received. Sales follow-up requested.')}],events:[{id:operationId,at,kind:'received'}],
        notes:[],nextAction:'',followUpDate:'',privateHistory:[],linkedPurchaseId:null,linkedAt:null,linkedQuotationId:null};
      await botCheckpoint(db,actor?.id??null,operationId,fingerprint);
      await persistSalesEnquiry(db,state,enquiry);
      if(actor){
        await recordReferenceSms(db,this.service,enquiry,actor);
        await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[operationId,actor.id,'booking-request',fingerprint,JSON.stringify(receipt)]);
      }else await db.query('INSERT INTO rt_guest_booking_requests(id,fingerprint,result) VALUES($1,$2,$3)',[operationId,fingerprint,receipt]);
      await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor?.id??null,'booking-request',operationId]);
      await this.service.business(db,{operationId,type:'booking_request_received',entity:'enquiry',entityId:id,reference:id,revision:enquiry.revision,actorId:actor?.id??null,actorType:actor?'account':'guest',ventureId,plotId,acquisition:guest?'website':'customer'});
      return receipt;
    });
  }
}
