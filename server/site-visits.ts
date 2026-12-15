import {customerAccess} from './customer-access.ts';
import {botCheckpoint} from './bot-protection.ts';
import {ventureRoute} from '../src/domain/ventureRoutes.ts';
import {publicContactTemplate} from '../src/domain/publicContact.ts';
import {REQUEST_MESSAGE_TEMPLATES} from '../src/domain/requestWorkspace.ts';
import {publicText} from '../src/domain/publicLocale.ts';
import type { PoolClient } from 'pg';
import type { DatabaseService } from './service.ts';
import { JourneyService } from './journey.ts';
import { canonical, email, exact, fail, internationalPhone, text, uuid } from './security.ts';
import { businessDate, validBusinessDate } from '../src/domain/salesTime.ts';
import { safeSourceRoute, SITE_VISIT_TIMES } from '../src/domain/siteVisitRequest.ts';
import { eligiblePromotion } from '../src/domain/campaignPromotion.ts';
import { campaignsIn } from '../src/domain/offers.ts';
import type { Enquiry, SiteVisitRequestContext } from '../src/domain/salesTypes.ts';
import { plotNumber } from '../src/domain/catalog.ts';
import type { DemoState, ProfileId } from '../src/domain/types.ts';
import { readState } from '../src/persistence/demoStorage.ts';
import { validateCustomerRequest, RequestFieldError } from '../src/domain/customerRequest.ts';
import type { RequestLanguage, VisitMode } from '../src/domain/customerRequest.ts';
import {PUBLIC_BROWSE_VENTURES} from './public-plots.ts';
import {FAQS} from '../src/domain/chatbot.ts';
import {chatText} from '../src/domain/chatLocale.ts';

function optional(value:unknown,label:string,max:number){return text(value??'',label,max,false)||null;}
function clean(value:unknown,general=false){
  const b=exact(value,['operationId','name','mobile','email','ventureId','preferredDate','preferredTime','remarks','country','region','device','browser','os','sessionReference','sourceRoute','campaignId','plotId','requestVersion','language','callingCode','identity','visitMode','pickup','requireQuestion','chatbot']);
  const modern=b.requestVersion!==undefined;
  let pickup=null;
  if(modern){try{pickup=validateCustomerRequest(b,general?'enquiry':'visit','0000-01-01');}catch(e){if(e instanceof RequestFieldError)fail(400,e.message,e.code,e.field);throw e;}}
  else if(['language','callingCode','visitMode','pickup','requireQuestion','identity','chatbot'].some(k=>Object.hasOwn(b,k)))fail(400,'Use the current request form.');
  const name=text(b.name,'Full name',80),mobile=internationalPhone(b.mobile),mail=optional(b.email,'Email',120);
  if(/[<>]/.test(name))fail(400,'Enter your name as plain text.');
  const remarks=typeof b.remarks==='string'?b.remarks.trim():'';
  if((b.remarks!==undefined&&typeof b.remarks!=='string')||remarks.length>1000||[...remarks].some(c=>(c.charCodeAt(0)<32&&!['\n','\r','\t'].includes(c))||c.charCodeAt(0)===127||c==='<'||c==='>'))fail(400,'Requirements must be plain text, up to 1,000 characters.');
  if(b.ventureId!==null&&typeof b.ventureId!=='string')fail(400,'Select a venture or Help me choose.');
  const preferredTime=b.preferredTime??'Any time';if(!SITE_VISIT_TIMES.includes(preferredTime as never))fail(400,'Choose one of the displayed time preferences.');
  const preferredDate=optional(b.preferredDate,'Preferred date',10);if(preferredDate&&!validBusinessDate(preferredDate))fail(400,'Enter a valid calendar date.');
  const country=optional(b.country,'Country',80),region=optional(b.region,'State / region',80);
  if([country,region].some(v=>v&&/[<>]/.test(v)))fail(400,'Location must be plain text.');
  const device=['mobile','tablet','desktop'].includes(String(b.device))?b.device as SiteVisitRequestContext['device']:'unknown';
  const metadata=(v:unknown)=>typeof v==='string'&&![...v].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127||c==='<'||c==='>')?v.trim().slice(0,80)||null:null;
  const context:SiteVisitRequestContext={type:'Site Visit',queue:'Unassigned Sales',preferredDate,preferredTime:preferredTime as SiteVisitRequestContext['preferredTime'],country,region,locationSource:country||region?'manual':'unavailable',device,browser:metadata(b.browser),os:metadata(b.os),sessionReference:b.sessionReference==null?null:uuid(b.sessionReference),sourceRoute:safeSourceRoute(b.sourceRoute)};
  if(modern)Object.assign(context,{requestVersion:2,language:b.language as RequestLanguage,callingCode:b.callingCode,timeZone:'Asia/Kolkata',visitMode:general?'self':b.visitMode as VisitMode,pickup});
  if(b.chatbot!==undefined)Object.assign(context,{chatbot:structuredClone(b.chatbot)});
  const plotId=optional(b.plotId,'Plot reference',140);
  return {...(modern?{identity:b.identity,requireQuestion:b.requireQuestion??false}:{}),...(plotId?{plotId}:{}),id:uuid(b.operationId),name,mobile,email:mail?email(mail):'',ventureId:b.ventureId,remarks,context,campaignId:optional(b.campaignId,'Campaign reference',100)};
}
export class SiteVisitService {
  service:DatabaseService;
  constructor(service:DatabaseService){this.service=service;}
  async choices(){return this.service.transaction(async db=>{
    const s=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
    return {ventures:s.catalog.ventures.filter(v=>PUBLIC_BROWSE_VENTURES.includes(v.id)).map(v=>({id:v.id,name:v.name,kind:v.kind,href:ventureRoute(v.id)??'#explore?venture='+encodeURIComponent(v.id)}))};
  });}
  async options(){return this.service.transaction(async db=>{
    const s=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
    return {today:businessDate(),ventures:s.catalog.ventures.filter(v=>PUBLIC_BROWSE_VENTURES.includes(v.id)).map(v=>({id:v.id,name:v.name,location:v.location,image:v.id==='grove'?'/assets/land-power/plots-800.webp':null,plots:s.catalog.plots.filter(p=>p.ventureId===v.id&&!p.sourceMissing).map(p=>({id:p.id,label:plotNumber(p)}))}))};
  });}
  async customer(db:PoolClient,session:string){
    if(!session||!(await customerAccess(db)).customerLoginEnabled)return null;
    const a=await this.service.actor(db,session);return a.role==='customer'?a.customer_id:null;
  }
  async submitGeneral(input:unknown,session:string,address:string){
    const b=exact(input,['operationId','name','mobile','email','ventureId','plotId','remarks','sourceRoute','campaignId','identity','requestVersion','language','callingCode','requireQuestion','chatbot']);
    if(!['guest','customer'].includes(String(b.identity)))fail(400,'Review the current enquiry identity.');
    return this.submit(b,session,address,true,b.identity==='customer');
  }
  async submit(input:unknown,session:string,address:string,general=false,expectedCustomer?:boolean){
    const raw={...input as Record<string,unknown>},modern=raw.requestVersion!==undefined;if(general&&!modern)delete raw.identity;
    // Customer contacts come from the authenticated account; submitted contact fields are not authority.
    if(general&&expectedCustomer&&!modern){const me=await this.service.me(session);if(me.role!=='customer'||!me.customer)fail(403,'Use your customer account for this enquiry.');raw.name=me.customer.name;raw.email=me.customer.email;raw.mobile=me.customer.mobile;}
    const b=clean(raw,general),material=general&&expectedCustomer&&!modern?{...b,name:null,email:null,mobile:null}:b;
    const fingerprint=this.service.secrets.lookup(canonical(general?{...material,general,expectedCustomer:!!expectedCustomer}:material));
    await this.service.limit('site-visit:'+address,20);
    return this.service.transaction(async db=>{
      // Shared with every canonical journey/workspace writer; re-read AFTER locking.
      await db.query('SELECT pg_advisory_xact_lock(735104316)');
      const customerId=await this.customer(db,session);
      if(modern&&!!customerId!==(b.identity==='customer'))fail(401,'Your sign-in state changed. Review this request before submitting.');
      if(general&&!!customerId!==expectedCustomer)fail(401,'Your sign-in state changed. Review this enquiry before submitting.');
      const actor=customerId?await this.service.actor(db,session):null;
      const table=general?'rt_public_enquiry_requests':'rt_site_visit_requests';
      const prior=(await db.query('SELECT '+(general?'account_id':'customer_id')+' AS owner,fingerprint,reference FROM '+table+' WHERE id=$1',[b.id])).rows[0];
      if(prior){if(prior.owner!==(general?actor?.id??null:customerId)||prior.fingerprint!==fingerprint)fail(409,'This submission key belongs to different request details. Recover the original unchanged request.');return {reference:prior.reference as string};}
      const source=await new JourneyService(this.service).state(db),s=readState(JSON.stringify(source)),at=new Date().toISOString();
      const venture=b.ventureId===null?null:s.catalog.ventures.find(v=>v.id===b.ventureId);
      if((b.ventureId!==null&&(!venture||!PUBLIC_BROWSE_VENTURES.includes(venture.id)))||(!general&&!venture))fail(400,'Choose an available venture to visit.');
      const plot=b.plotId?s.catalog.plots.find(p=>p.id===b.plotId&&p.ventureId===venture?.id):null;
      if(b.plotId&&(!plot||plot.sourceMissing))fail(400,'The selected plot is unavailable for this venture.');
      if(b.context.preferredDate&&b.context.preferredDate<businessDate(at))fail(400,'Preferred date cannot be in the past (IST).','date','preferredDate');
      const candidate=b.campaignId?campaignsIn(source.catalog).find(c=>c.id===b.campaignId&&c.ventureId===venture?.id):null;
      const campaign=candidate&&eligiblePromotion(source,candidate)?candidate:null;
      if(b.campaignId&&!candidate)fail(400,'The campaign context is unavailable for this venture.');
      if(b.campaignId&&!campaign)fail(409,'This offer is no longer available. Your details are retained; continue without the offer or review the current campaign.','offer');
      let profileId:ProfileId|null=null;
      if(customerId){const c=(await db.query('SELECT name,email,mobile,source_profile_id FROM rt_current_customer_contacts WHERE id=$1',[customerId])).rows[0];if(!c)fail(403,'Customer context is unavailable.');profileId=(c.source_profile_id??'customer-'+customerId) as ProfileId;s.profiles=s.profiles.filter(p=>p.id!==profileId);s.profiles.push({id:profileId,name:c.name,email:c.email,mobile:c.mobile});if(general&&!modern){b.name=c.name;b.email=c.email;b.mobile=internationalPhone(c.mobile);}}
      const id='ENQ-'+String(++s.sales.sequence).padStart(4,'0');
      const enquiry:Enquiry={id,reference:id,revision:0,customerId:profileId,ventureId:venture?.id??null,plotId:plot?.id??null,contact:{name:b.name,email:b.email,mobile:b.mobile},context:{venture:venture?.name??'Help me choose',location:venture?.location??'Venture not selected',plot:plot?plotNumber(plot):null},createdAt:at,source:{channel:'Website Site Visit',campaign:campaign?{id:campaign.id,revision:campaign.revision,title:campaign.title}:null},siteVisitRequest:b.context,progress:'New',messages:[{id:b.id,at,text:b.remarks||'Site-visit request. Please contact me to discuss the arrangements.'}],events:[{id:b.id,at,kind:'received'}],notes:[],nextAction:'',followUpDate:'',privateHistory:[],linkedPurchaseId:null,linkedAt:null,linkedQuotationId:null};
      if(general){delete enquiry.siteVisitRequest;enquiry.source.channel=b.context.chatbot?'Website chatbot':'Website enquiry';enquiry.publicEnquiry={type:'General enquiry',queue:'Unassigned Sales',sourceRoute:b.context.sourceRoute,...(modern?{requestVersion:2,language:b.context.language,callingCode:b.context.callingCode}:{}),...(b.context.chatbot?{chatbot:b.context.chatbot}:{})};
        const topic=FAQS.find(f=>f.id===b.context.chatbot?.topicId);
        enquiry.messages[0].text=b.remarks||(b.context.chatbot?.intent==='callback'?'Callback requested. Please call me about my enquiry.':topic?'Follow-up requested: '+chatText('en',`faq.${topic.key}`):'Please contact me about this venture.');}
      const approvedTemplate=publicContactTemplate(b.remarks);
      if(approvedTemplate&&modern){const language=b.context.language!;enquiry.messages[0].text=publicText(language,REQUEST_MESSAGE_TEMPLATES[approvedTemplate].text);enquiry.messages[0].requestMeta={authorId:actor?.id??'guest',author:'customer',language,templateId:approvedTemplate,source:'Website'};}
      await botCheckpoint(db,actor?.id??null,b.id,fingerprint);
      await persistSalesEnquiry(db,s,enquiry);
      await db.query('INSERT INTO '+table+'(id,'+(general?'account_id':'customer_id')+',fingerprint,reference,created_at) VALUES($1,$2,$3,$4,$5)',[b.id,general?actor?.id??null:customerId,fingerprint,id,at]);
      await this.service.business(db,{operationId:b.id,type:general?'enquiry_received':'visit_requested',entity:'enquiry',entityId:id,reference:id,revision:enquiry.revision,actorId:actor?.id??null,actorType:actor?'account':'guest',ventureId:enquiry.ventureId,plotId:enquiry.plotId,acquisition:enquiry.publicEnquiry?.chatbot?'chatbot':campaign?'campaign':'website'});
      return {reference:id};
    });
  }
}

/** Shared canonical Sales write; callers hold its advisory lock and their receipt transaction. */
export async function persistSalesEnquiry(db:PoolClient,state:DemoState,enquiry:Enquiry){
 state.sales.enquiries.push(enquiry);state.revision++;
 await db.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET state=EXCLUDED.state,revision=rt_demo_journey.revision+1',[JSON.stringify(state)]);
}
