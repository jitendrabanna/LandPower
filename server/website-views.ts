import {salesStaff} from '../src/domain/accountAccess.ts';
import {permissionAllowed} from '../src/domain/accountPermissions.ts';
import {ventureRoute} from '../src/domain/ventureRoutes.ts';
import {resolveWebsitePublic} from '../src/domain/websiteReads.ts';
import type {DatabaseService} from './service.ts';
import {JourneyService} from './journey.ts';
import {WorkspaceService} from './workspace.ts';
import {displayPlot,requestCampaign} from './booking-requests.ts';
import {projectBrowse} from './public-plots.ts';
import {websiteText,monetaryText} from '../src/domain/websitePresentation.ts';
import {campaignsIn,allocated} from '../src/domain/offers.ts';
import {readPresentation} from '../src/domain/campaignPresentation.ts';
import {eligiblePromotion,promotionVenture} from '../src/domain/campaignPromotion.ts';
import type {PublicPromotion,PromotionResponse} from '../src/domain/campaignPromotion.ts';
import type {PublicTranslations} from '../src/domain/contentTranslations.ts';
import type {DemoState} from '../src/domain/types.ts';
import {plotNumber} from '../src/domain/catalog.ts';
import {statusFor,STATUSES} from '../src/domain/inventory.ts';
import {areaText,SOURCE_DATE} from '../src/domain/measurements.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {fail} from './security.ts';
import type {WebsiteAccount,WebsiteBrowse,WebsiteRecord,WebsiteWorkspace,WebsitePlotRecord} from '../src/domain/websiteViews.ts';

export function websiteTranslations(value:PublicTranslations|undefined):PublicTranslations|undefined {
  return value?Object.fromEntries(Object.entries(value).map(([language,fields])=>[language,Object.fromEntries(Object.entries(fields).map(([key,text])=>[key,websiteText(text)]))])):undefined;
}
export function websitePromotion(p:PublicPromotion):PublicPromotion {
  return {id:p.id,revision:p.revision,venture:{...p.venture,name:websiteText(p.venture.name),location:websiteText(p.venture.location)},
    eyebrow:websiteText(p.eyebrow),headline:websiteText(p.headline),message:websiteText(p.message),details:websiteText(p.details),
    ...(p.kind==='membership'?{kind:'membership' as const,membership:structuredClone(p.membership)}:{discount:{kind:'percentage' as const,basisPoints:p.discount.basisPoints,basis:'plot base price' as const},applicability:p.applicability}),
    simulated:false,...(p.translations?{translations:websiteTranslations(p.translations)}:{})};
}
export function websiteBrowse(s:DemoState,id:string):WebsiteBrowse {
  const source=projectBrowse(s,id);
  const published=resolveWebsitePublic(s,{familyId:'venture:'+id,kind:'venture',ventureId:id});
  const presentation=published.status==='PUBLISHED'&&published.content?.page?published.content:undefined;
  if(source.venture.inventoryMode==='reference-only'&&!presentation)throw Error('Published venture content is unavailable.');
  const campaigns=source.campaigns.filter(p=>!campaignsIn(s.catalog).find(c=>c.id===p.id)?.legacyOfferId).map(websitePromotion);
  return {...(presentation?{presentation}:{}),venture:{...source.venture,name:websiteText(source.venture.name),description:websiteText(source.venture.description)},
    ventures:source.ventures.map(v=>({...v,name:websiteText(v.name),description:websiteText(v.description)})),
    plots:s.catalog.plots.filter(p=>p.ventureId===id).map(displayPlot),
    facts:Object.fromEntries(source.plots.map(p=>[p.id,{status:source.facts[p.id].status,
      bookable:source.facts[p.id].status==='Available'&&!p.sourceMissing&&!allocated(p,s.purchases),
      issue:p.sourceMissing?'Inventory verification pending':source.facts[p.id].status==='Needs review'?'Status needs review':null}])),
    offers:Object.fromEntries(s.catalog.plots.filter(p=>p.ventureId===id).map(p=>{const c=requestCampaign(s,p);return [p.id,{id:c?.id??'no-active-campaign',appliesTo:'base',discountBasisPoints:c?c.percentage*100:0,...(c?{campaignId:c.id,campaignRevision:c.revision}:{})}];})),
    campaigns,campaignAvailability:source.campaignAvailability,capturedAt:source.capturedAt,revision:source.revision,sourceDate:source.sourceDate,simulation:false};
}
function records(value:unknown):Record<string,unknown>[] {return Array.isArray(value)?value.filter(v=>v&&typeof v==='object') as Record<string,unknown>[]:[];}
function record(value:Record<string,unknown>,label:string,historical:boolean):WebsiteRecord {
  const str=(key:string)=>typeof value[key]==='string'?websiteText(value[key] as string):'';
  return {id:str('id'),title:str('name')||str('title')||str('reference')||str('id'),status:historical?'Historical test record':str('status')||str('stage')||'Recorded',historical,
    ...(str('createdAt')?{createdAt:str('createdAt')}:{}),...(str('reference')?{reference:str('reference')}:{}),
    facts:[{label:'Record type',value:label},...['purchaseId','enquiryId','customerId'].flatMap(k=>str(k)?[{label:k==='purchaseId'?'Related record':k==='enquiryId'?'Enquiry':'Customer',value:str(k)}]:[])]};
}
export class WebsiteViewService {
  readonly service:DatabaseService;
  constructor(service:DatabaseService){this.service=service;}
  async browse(id:string){return this.service.transaction(async db=>{
    try{return websiteBrowse(readState(JSON.stringify(await new JourneyService(this.service).state(db))),id);}catch{return fail(503,'Current venture inventory is unavailable. Please retry.');}
  });}
  async plotRecord(session:string,ventureId:string,plotId:string):Promise<WebsitePlotRecord>{return this.service.transaction(async db=>{
    const actor=await this.service.actor(db,session);
    const s=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
    const p=s.catalog.plots.find(p=>p.id===plotId&&p.ventureId===ventureId);
    if(!p||!ventureRoute(ventureId))return fail(404,'Plot record not found.');
    const privateDetails=actor.role!=='customer'&&['workspace','sales','documents','management'].some(m=>(m!=='sales'||salesStaff(actor.role))&&permissionAllowed(actor.role,actor.permission_overrides,m,'view'));
    const source=p.sourceRecord;
    return {ventureId,plotId,status:statusFor(p,s),privateDetails,
      source:source?{status:source.status,registrationDate:source.registrationDate||null,capturedAt:SOURCE_DATE,
        ...(privateDetails?{customer:websiteText(source.customer,'')||null,documentNumber:websiteText(source.documentNo,'')||null}:{})}:null,
      activity:s.workspace.history.filter(h=>h.entity==='plot'&&h.entityId===p.id).flatMap(h=>h.fields.filter(f=>['Availability','initialStatus'].includes(f.field)&&STATUSES.includes(f.before as typeof STATUSES[number])&&STATUSES.includes(f.after as typeof STATUSES[number])&&f.before!==f.after).map(f=>({id:h.id,at:h.at,from:f.before,to:f.after,...(privateDetails?{actor:websiteText(h.staff.name,'')}:{} )}))).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,20)};
  });}
  async promotion(id?:string):Promise<PromotionResponse>{if(id!==undefined&&!/^[\w-]{1,140}$/.test(id))fail(400,'Invalid campaign reference.');return this.service.transaction(async db=>{
    const state=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
    const choices=campaignsIn(state.catalog).filter(c=>!c.legacyOfferId&&(!id||c.id===id)).flatMap(c=>{const p=eligiblePromotion(state,c);return p?[websitePromotion(p)]:[];});
    choices.sort((a,b)=>readPresentation(campaignsIn(state.catalog).find(c=>c.id===b.id)!.presentation).priority-readPresentation(campaignsIn(state.catalog).find(c=>c.id===a.id)!.presentation).priority||a.id.localeCompare(b.id));
    const promotion=choices[0]??null,linked=id?campaignsIn(state.catalog).find(c=>c.id===id&&!c.legacyOfferId):undefined;return {promotion,venture:promotion?.venture??(linked?promotionVenture(state,linked.ventureId):null),...(id?{status:linked?.status??'missing' as const}:{})};
  });}
  async account(session:string):Promise<WebsiteAccount>{return this.service.transaction(async db=>{
    const a=await this.service.actor(db,session);
    if(a.role!=='customer'||!a.customer_id)fail(403,'Customer access is required.');
    const c=(await db.query('SELECT id,name,source_profile_id FROM rt_customers WHERE id=$1',[a.customer_id])).rows[0];
    const s=readState(JSON.stringify(await new JourneyService(this.service).state(db))),profile=c.source_profile_id??'customer-'+c.id;
    const owned=s.sales.enquiries.filter(e=>e.customerId===profile);
    return {name:c.name,requests:owned.flatMap(e=>{const b=e.bookingRequest;if(!b||b.customerId!==c.id||b.accountId!==a.id)return [];
      return [{reference:e.reference,status:'New' as const,progress:e.progress,submittedAt:e.createdAt,venture:{id:e.ventureId!,name:websiteText(e.context.venture)},plot:{id:e.plotId!,number:e.context.plot!},funding:b.funding,preferredBank:b.preferredBank,campaign:b.campaign,language:b.language}];}),
      enquiries:owned.filter(e=>!e.bookingRequest).map(e=>({reference:e.reference,venture:websiteText(e.context.venture),plot:e.context.plot,progress:e.progress,createdAt:e.createdAt})),
      records:s.purchases.filter(p=>p.profileId===profile).map(p=>({id:p.id,title:websiteText(p.venture.name)+' · Plot '+plotNumber(p.plot),status:'Historical test record',createdAt:p.createdAt,historical:true,
        facts:[{label:'Plot',value:plotNumber(p.plot)},{label:'Area',value:areaText(p.plot.area)+' sq yd'}]}))};
  });}
  async conversation(session:string,reference:string){return this.service.transaction(async db=>{
    const b=await new JourneyService(this.service).bind(db,session),s=readState(JSON.stringify(await new JourneyService(this.service).state(db)));
    const e=s.sales.enquiries.find(e=>e.reference===reference&&e.customerId===b.profileId);if(!e)return fail(404,'Request not found for this account.');
    return {reference:e.reference,revision:e.revision,progress:e.progress,messages:e.messages.map(m=>({id:m.id,at:m.at,text:m.text}))};
  });}
  async request(session:string,reference:string){
    if(!/^ENQ-[0-9]{4,}$/.test(reference))fail(400,'Invalid request reference.');
    const account=await this.account(session),request=account.requests.find(r=>r.reference===reference);
    if(!request)fail(404,'Request not found for this account.');return request;
  }
  async workspace(session:string,module:unknown,venture:unknown=''):Promise<WebsiteWorkspace>{return this.service.transaction(async db=>{
    const {state:s,module:m}=await new WorkspaceService(this.service).bind(db,session,module);
    if(typeof venture!=='string'||venture&&!s.catalog.ventures.some(v=>v.id===venture))fail(400,'Choose a valid venture.');
    const scoped=(id:unknown)=>!venture||id===venture;
    const result:WebsiteRecord[]=[];
    if(m.id==='workspace')for(const p of s.catalog.plots.filter(p=>scoped(p.ventureId)))result.push({ventureId:p.ventureId,id:p.id,title:'Plot '+plotNumber(p),status:statusFor(p,s),facts:[{label:'Venture',value:websiteText(s.catalog.ventures.find(v=>v.id===p.ventureId)?.name)},{label:'Area',value:areaText(p.area)+' sq yd'},{label:'Facing',value:p.facing},{label:'Road',value:p.road+' ft'}]});
    else if(m.id==='campaigns')for(const c of campaignsIn(s.catalog).filter(c=>scoped(c.ventureId)))result.push({ventureId:c.ventureId??undefined,id:c.id,title:websiteText(c.title),status:c.status,facts:c.kind==='membership'?[{label:'Promotion type',value:'Membership benefits'}]:[{label:'Selected plots',value:String(c.targetPlotIds.length)},...(!c.legacyOfferId&&eligiblePromotion(s,c)?[{label:'Applicable campaign',value:String((c.discountBasisPoints??0)/100)+'%'}]:[])],historical:!!c.legacyOfferId});
    else if(['finance','collections','management'].includes(m.id))for(const p of s.purchases.filter(p=>scoped(p.ventureId)))result.push({ventureId:p.ventureId,id:p.id,title:websiteText(p.venture.name)+' · Plot '+plotNumber(p.plot),status:'Historical test record',createdAt:p.createdAt,historical:true,facts:[{label:'Customer',value:p.customer.name},{label:'Plot',value:plotNumber(p.plot)}]});
    else {
      const source:Record<string,unknown>=m.id==='documents'?s.documents as unknown as Record<string,unknown>:m.id==='registration'?s.registration as unknown as Record<string,unknown>:m.id==='support'?s.support as unknown as Record<string,unknown>:m.id==='bank-loans'?s.bankLoans as unknown as Record<string,unknown>:s.websiteContent as unknown as Record<string,unknown>;
      const key=m.id==='documents'||m.id==='registration'?'cases':m.id==='support'?'requests':m.id==='bank-loans'?'referrals':'versions';
      for(const value of records(source?.[key]).filter(v=>scoped(v.ventureId??s.purchases.find(p=>p.id===v.purchaseId)?.ventureId)))result.push(record(value,m.label,['documents','registration','support','bank-loans'].includes(m.id)));
    }
    const enquiries=s.sales.enquiries.filter(e=>scoped(e.ventureId));
    return {module:m.id,label:m.label,records:result,capturedAt:new Date().toISOString(),selectedVenture:venture as string,ventures:s.catalog.ventures.map(v=>({id:v.id,name:websiteText(v.name),href:ventureRoute(v.id)})),...(m.id==='management'?{requestCounts:{total:enquiries.length,open:enquiries.filter(e=>['New','In progress'].includes(e.progress)).length,closed:enquiries.filter(e=>e.progress==='Closed').length,bookings:enquiries.filter(e=>e.bookingRequest).length,visits:enquiries.filter(e=>e.siteVisitRequest).length}}:{})};
  });}
}

/** The operation ledger retains its original result. Website recovery exposes only usable identifiers/status. */
export function websiteOperation(value:unknown):unknown {
 if(value===null||typeof value!=='object')return typeof value==='string'?websiteText(value):value;
 if(Array.isArray(value))return value.map(websiteOperation);
 const fields=['action','result','ok','code','message','id','reference','status','createdAt','submittedAt','cancelled','unchanged','replayed','duplicate','delivery','enquiryId','purchaseId','caseId','visitId','quotationId','recordId','operationId','value','venture','plot','funding','preferredBank','campaign','language','name','number','revision','percentage'];
 return Object.fromEntries(Object.entries(value).filter(([key])=>fields.includes(key)).map(([key,item])=>[key,websiteOperation(item)]));
}

export function websiteGallery<T extends import('../src/domain/gallery.ts').PublicGallery|import('../src/domain/gallery.ts').Gallery>(data:T):T {
 const result=structuredClone(data);
 for(const media of result.media){
   const restricted=[media.title,media.caption,media.alt,JSON.stringify(media.translations??{})].some(v=>monetaryText.test(v));
   media.title=websiteText(media.title);media.caption=websiteText(media.caption);media.alt=websiteText(media.alt);
   if('state' in media){
     // Editing a substituted source could overwrite original copy or validate a stale translation.
     // Keep originals intact and withhold only this affected editor until editorial review.
     if(restricted){media.contentRestricted=true;delete media.translations;}
   }else media.translations=websiteTranslations(media.translations);
 }
 return result;
}
