import {InventoryService} from './inventory.ts';
import {BookingApprovalService} from './booking-approvals.ts';
import {SalesDocumentService} from './sales-documents.ts';
import {CustomerAccessService,requireCustomerAccess} from './customer-access.ts';
import {WhatsAppService} from './whatsapp.ts';
import {BotProtection} from './bot-protection.ts';
import {VentureContentService} from './venture-content.ts';
import {publicContactTemplate} from '../src/domain/publicContact.ts';
import {RequestIntegrationService} from './request-integrations.ts';
import {OutboundWorker} from './outbound-worker.ts';
import {SalesWorkspaceService} from './sales-workspace.ts';
import {RequestWorkspaceService} from './request-workspace.ts';
import {strictSalesInbox} from './request-website-policy.ts';
import {BookingRequestService} from './booking-requests.ts';
import {websiteText} from '../src/domain/websitePresentation.ts';
import {WebsiteViewService,websiteOperation,websiteGallery} from './website-views.ts';
import { GalleryService } from './gallery.ts';
import { JourneyService } from './journey.ts';
import {CampaignPromotionService} from './campaign-promotion.ts';
import {WebsiteAppearanceService} from './website-appearance.ts';
import { WorkspaceService } from './workspace.ts';
import { AdminUsersService } from './admin-users.ts';
import { SiteVisitService } from './site-visits.ts';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import {encodeStatic} from './static-encoding.ts';
import { resolve, extname, sep } from 'node:path';
import { ApiError, exact, fail, text } from './security.ts';
import { cityProvider } from './customer-providers.ts';
import { channelsFor } from './customer-providers.ts';
import { ACTIVATION_POLICY, SIGNUP_POLICY } from './signup.ts';
import type { CityProvider } from './customer-providers.ts';
import type { DatabaseService } from './service.ts';

export function application(service: DatabaseService, origin: string, secure: boolean, staticRoot?: string, cities:CityProvider=cityProvider(),bot=new BotProtection(service,origin),whatsapp=new WhatsAppService(service,origin)) {
  if(service.signup.provider.testOnly&&(secure||!['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)))throw Error('Simulated verification cannot run on a shared or production origin.');
  service.whatsapp=whatsapp;
  const integrations=new RequestIntegrationService(service),outbound=new OutboundWorker(service);
  if(Object.values(service.outbound).some(a=>a?.testOnly)&&(secure||!['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)))throw Error('Local outbound adapters cannot run on a shared origin.');
  const gallery=new GalleryService(service);const ventureContent=new VentureContentService(service);
  const requests=new RequestWorkspaceService(service);
  const salesWorkflow=new SalesWorkspaceService(service),salesFiles=new SalesDocumentService(salesWorkflow);
  const approvals=new BookingApprovalService(salesWorkflow);
  const journey=new JourneyService(service);
  const workspace=new WorkspaceService(service);
  const inventory=new InventoryService(service);
  const campaigns=new CampaignPromotionService(service);
  const appearance=new WebsiteAppearanceService(service);
  const customerAccess=new CustomerAccessService(service);
  const adminUsers=new AdminUsersService(service);
  const siteVisits=new SiteVisitService(service);
  const bookingRequests=new BookingRequestService(service),website=new WebsiteViewService(service);
  const cookieName=secure?'__Host-radiant_session':'radiant_local_session';
  const session=(req:IncomingMessage)=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
  const cookie=(value:string)=>`${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value?28800:0}${secure?'; Secure':''}`;
  const server=createServer(async(req,res)=> {
    res.setHeader('Cache-Control','no-store'); res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer'); res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(self)');
    if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
    const send=(status:number,body:unknown)=> {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));};
    try {
      const url=new URL(req.url||'/',origin), path=url.pathname;
      if(!path.startsWith('/api/')) {await staticFile(req,res,path,staticRoot);return;}
      if(path==='/api/outbound/callback/whatsapp'){
        if(req.method==='GET'){const challenge=await whatsapp.challenge(url.searchParams);res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});res.end(challenge);return;}
        if(req.method!=='POST')fail(405,'Method not allowed.');
        if(!req.headers['content-type']?.startsWith('application/json'))fail(415,'JSON is required.');
        const parts:Buffer[]=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>1024*1024)fail(413,'Provider event is too large.');parts.push(Buffer.from(chunk));}
        await whatsapp.callback(Buffer.concat(parts),req.headers['x-hub-signature-256']);send(200,{received:true});return;
      }
      if(req.method==='POST'&&['/api/outbound/callback/sms','/api/outbound/callback/bank'].includes(path)){
        const parts:Buffer[]=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>65536)fail(413,'Provider event is too large.');parts.push(Buffer.from(chunk));}
        await outbound.callback(path.endsWith('/sms')?'sms':'bank',Buffer.concat(parts),req.headers,origin+path);send(200,{received:true});return;
      }
      if(!['GET','POST'].includes(req.method||''))fail(405,'Method not allowed.');
      if(req.headers['sec-fetch-site']==='cross-site')fail(403,'Cross-site requests are not allowed.');
      if(req.method==='POST') {
        if(req.headers.origin!==origin)fail(403,'Request origin is not allowed.');
        if(!req.headers['content-type']?.startsWith('application/json'))fail(415,'JSON is required.');
      }
      const address=req.socket.remoteAddress||'unknown'; // Never trust a caller-supplied forwarding header.
      if(path==='/api/bot-policy'&&req.method==='GET'){send(200,await bot.policy(url.searchParams.get('route')??'',address));return;}
      if(path==='/api/admin/whatsapp'&&req.method==='GET'){send(200,await whatsapp.status(session(req)));return;}
      if(path==='/api/admin/whatsapp/history'&&req.method==='GET'){send(200,await whatsapp.history(session(req),Object.fromEntries(url.searchParams)));return;}
      if(path==='/api/admin/whatsapp/detail'&&req.method==='GET'){send(200,await whatsapp.detail(session(req),url.searchParams.get('id')??''));return;}
      if(path==='/api/admin/security'&&req.method==='GET'){send(200,await bot.status(session(req)));return;}
      if(path==='/api/public/customer-access'&&req.method==='GET'){if(url.search)fail(400,'Unsupported customer access query.');send(200,await customerAccess.read());return;}
      if(path==='/api/admin/customer-access'&&req.method==='GET'){send(200,await customerAccess.adminRead(session(req)));return;}
      if(path==='/api/public/booking-request'&&req.method==='GET'){exact(Object.fromEntries(url.searchParams),['venture','plot']);send(200,await bookingRequests.guestContext(url.searchParams.get('venture')??'',url.searchParams.get('plot')??''));return;}
      if(path==='/api/public/appearance'&&req.method==='GET'){if(url.search)fail(400,'Unsupported appearance query.');send(200,await appearance.read());return;}
      if(path==='/api/admin/appearance'&&req.method==='GET'){send(200,await appearance.adminRead(session(req)));return;}
      if(path==='/api/campaigns/authoring'&&req.method==='GET'){send(200,await campaigns.authoring(session(req)));return;}
      if(path==='/api/campaign-promotion'&&req.method==='GET'){if([...url.searchParams.keys()].some(k=>k!=='id'))fail(400,'Unsupported promotion query.');send(200,await website.promotion(url.searchParams.get('id')??undefined));return;}
      if(path==='/api/site-visits/options'&&req.method==='GET'){send(200,await siteVisits.options());return;}
      if(path==='/api/public/venture-choices'&&req.method==='GET'){if(url.search)fail(400,'Unsupported venture query.');send(200,await siteVisits.choices());return;}
      if(path.startsWith('/api/request-integrations/')&&req.method==='GET'){
        if([...url.searchParams.keys()].some(k=>!['reference','kind','before'].includes(k)))fail(400,'Unsupported integration query.');const ref=url.searchParams.get('reference')??'';
        if(path==='/api/request-integrations/detail'){send(200,await integrations.detail(session(req),ref));return;}
        if(path==='/api/request-integrations/history'){send(200,await integrations.history(session(req),ref,url.searchParams.get('kind'),url.searchParams.get('before')));return;}
        fail(404,'Integration view not found.');
      }
      if(req.method==='GET'&&path==='/api/inventory/queue'){
        const {requests,ventures}=await inventory.queue(session(req));
        send(200,{ventures,requests:requests.map(({reference,revision,ventureId,venture,plotId,number,actor,at,status,reviewRequired,changes})=>
          ({reference,revision,ventureId,venture,plotId,number,actor,at,status,reviewRequired,fields:changes.length}))});return;
      }
      if(req.method==='GET'&&path==='/api/inventory/request'){
        const query=exact(Object.fromEntries(url.searchParams),['reference']);
        send(200,await inventory.review(session(req),String(query.reference??'')));return;
      }
      if(req.method==='GET'&&['/api/inventory','/api/inventory/plot','/api/inventory/requests'].includes(path)){
        const query=exact(Object.fromEntries(url.searchParams),path==='/api/inventory/plot'?['venture','plot']:['venture']);
        const venture=String(query.venture??''),token=session(req);
        send(200,path==='/api/inventory'?await inventory.list(token,venture):path==='/api/inventory/requests'?
          await inventory.requests(token,venture):await inventory.detail(token,venture,String(query.plot??'')));return;
      }
      if(path==='/api/sales-approvals/review'&&req.method==='GET'){
        exact(Object.fromEntries(url.searchParams),['reference']);
        send(200,await approvals.review(session(req),url.searchParams.get('reference')??''));return;
      }
      if(path.startsWith('/api/sales-workspace/')&&req.method==='GET'){
        const query=Object.fromEntries(url.searchParams);
        if(path==='/api/sales-workspace/preview'){
          exact(query,['reference','document','version']);
          const copy=await salesFiles.preview(session(req),query.reference,query.document,query.version);
          res.writeHead(200,{'Content-Type':copy.mime,'Content-Length':copy.bytes.length,'Content-Security-Policy':"sandbox; default-src 'none'"});
          res.end(copy.bytes);return;
        }
        if(path==='/api/sales-workspace/queue'){send(200,await salesWorkflow.queue(session(req),query));return;}
        exact(query,['reference','before']);const ref=url.searchParams.get('reference')??'';
        if(path==='/api/sales-workspace/team'){send(200,await salesWorkflow.team(session(req),ref));return;}
        if(path==='/api/sales-workspace/agents'){send(200,await salesWorkflow.agents(session(req),ref));return;}
        if(path==='/api/sales-workspace/detail'){send(200,await salesWorkflow.detail(session(req),ref));return;}
        if(path==='/api/sales-workspace/activity'){send(200,await salesWorkflow.activity(session(req),ref,url.searchParams.get('before')));return;}
      }
      if(path==='/api/sales/enquiries'&&req.method==='GET'){send(200,strictSalesInbox(await workspace.salesInbox(session(req))));return;}
      if(path==='/api/registration-options'&&req.method==='GET'){await requireCustomerAccess(service.pool);const channels=channelsFor(service.activation.provider);send(200,{verificationAvailable:channels.length===2,channels,policy:SIGNUP_POLICY,activationPolicy:ACTIVATION_POLICY,simulatedVerification:!!service.signup.provider.testOnly,locationAvailable:cities.configured});return;}
      if(path==='/api/customer-directory'&&req.method==='GET'){send(200,await service.customerDirectory(session(req),url.searchParams.get('q')||'',url.searchParams.get('page')||'1'));return;}
      if(path==='/api/workspace'&&req.method==='GET'){send(200,url.searchParams.get('module')==='management'?await workspace.read(session(req),'management'):await website.workspace(session(req),url.searchParams.get('module'),url.searchParams.get('venture')??''));return;}
      if(path==='/api/website/plot-record'&&req.method==='GET'){exact(Object.fromEntries(url.searchParams),['venture','plot']);send(200,await website.plotRecord(session(req),url.searchParams.get('venture')??'',url.searchParams.get('plot')??''));return;}
      if(path.startsWith('/api/ventures/')&&req.method==='GET'){send(200,await website.browse(path.slice('/api/ventures/'.length)));return;}
      if(path==='/api/journey/quote'&&req.method==='GET'){send(200,await journey.quote(session(req),url.searchParams.get('plot')||'',url.searchParams.get('plan')||undefined,url.searchParams.get('venture')??'grove'));return;}
      if(path==='/api/journey/account'&&req.method==='GET'){send(200,await website.account(session(req)));return;}
      if(path==='/api/gallery/assignments'&&req.method==='GET'){send(200,await gallery.assignments(session(req)));return;}
      if(path.startsWith('/api/gallery/')&&req.method==='GET'){send(200,websiteGallery(await gallery.list(path.slice('/api/gallery/'.length),url.searchParams.has('manage')?session(req):undefined)));return;}
      if(path.startsWith('/api/media/')&&req.method==='GET'){const [, , ,id,variant]=path.split('/');const asset=await gallery.asset(id,variant,session(req));res.writeHead(200,{'Content-Type':asset.mime});res.end(asset.bytes);return;}
      if(path==='/api/catalogue'&&req.method==='GET'){const c=await service.catalogue();send(200,{projects:c.projects.map(p=>({id:p.id,name:websiteText(p.name),location:websiteText(p.location),description:websiteText(p.description),revision:p.revision})),plots:c.plots.map(p=>({id:p.id,projectId:p.projectId,number:p.number,area:p.area,status:p.status,revision:p.revision}))});return;}
      if(path==='/api/booking-request'&&req.method==='GET'){if([...url.searchParams.keys()].some(k=>!['venture','plot'].includes(k)))fail(400,'Unsupported booking context.');send(200,await bookingRequests.context(session(req),url.searchParams.get('venture')||'',url.searchParams.get('plot')||''));return;}
      if(path.startsWith('/api/request-workspace/')&&req.method==='GET'){
        if([...url.searchParams.keys()].some(k=>!['reference','before','document'].includes(k)))fail(400,'Unsupported request query.');
        const ref=url.searchParams.get('reference')??'',before=url.searchParams.get('before');
        if(path==='/api/request-workspace/list'){send(200,await requests.list(session(req),before));return;}
        if(path==='/api/request-workspace/detail'){send(200,await requests.detail(session(req),ref));return;}
        if(path==='/api/request-workspace/messages'){send(200,await requests.messages(session(req),ref,before));return;}
        if(path==='/api/request-workspace/activity'){send(200,await requests.activity(session(req),ref,before));return;}
        if(path==='/api/request-workspace/versions'){send(200,await requests.history(session(req),ref,url.searchParams.get('document')??'',before));return;}
        if(path==='/api/request-workspace/acknowledgement'){send(200,await requests.acknowledgement(session(req),ref));return;}
        if(path.startsWith('/api/request-workspace/copies/')){const copy=await requests.copy(session(req),ref,path.slice('/api/request-workspace/copies/'.length));res.writeHead(200,{'Content-Type':copy.mime,'Content-Length':copy.bytes.length,'Content-Disposition':'attachment; filename="'+copy.filename+'"','Content-Security-Policy':"sandbox; default-src 'none'"});res.end(copy.bytes);return;}
        fail(404,'Request view not found.');
      }
      if(path==='/api/website/conversation'&&req.method==='GET'){if([...url.searchParams.keys()].some(k=>k!=='reference'))fail(400,'Unsupported request query.');send(200,await requests.messages(session(req),url.searchParams.get('reference')??''));return;}
      if(path==='/api/website/request'&&req.method==='GET'){if([...url.searchParams.keys()].some(k=>k!=='reference'))fail(400,'Unsupported request query.');send(200,await website.request(session(req),url.searchParams.get('reference')??''));return;}
      if(path==='/api/website/account'&&req.method==='GET'){send(200,await website.account(session(req)));return;}
      if(path==='/api/website/ventures'&&req.method==='GET'){send(200,await ventureContent.listings());return;}
      if(path==='/api/website/content'&&req.method==='GET'){send(200,await ventureContent.authoring(session(req),url.searchParams.get('venture')??''));return;}
      if(path==='/api/website/workspace'&&req.method==='GET'){send(200,await website.workspace(session(req),url.searchParams.get('module'),url.searchParams.get('venture')??''));return;}
      if(path==='/api/session'&&req.method==='GET'){const me=await service.me(session(req));const settings=await bot.settings();send(200,{...me,canManageBotProtection:me.role==='admin'&&me.id===settings.controller_id,canManageWhatsApp:me.role==='admin'&&me.id===(await whatsapp.settings()).controller_id});return;}
      if(path.startsWith('/api/admin/users/')&&req.method==='GET'){send(200,await adminUsers.detail(session(req),path.slice('/api/admin/users/'.length)));return;}
      if(path==='/api/customers'&&req.method==='GET'){send(200,await service.customers(session(req),url.searchParams.get('q')||''));return;}
      if(path==='/api/reservations'&&req.method==='GET'){const rows=await service.reservations(session(req));send(200,rows.map(r=>({id:r.id,reference:r.reference,customerId:r.customerId,customerName:r.customerName,projectName:r.projectName,plotNumber:r.plotNumber,status:r.status,createdAt:r.createdAt})));return;}
      if(path.startsWith('/api/outcomes/')&&req.method==='GET'){send(200,websiteOperation(await service.outcome(session(req),path.slice('/api/outcomes/'.length))));return;}
      if(path.startsWith('/api/invitations/')&&req.method==='GET'){send(200,await service.invitation(session(req),path.slice('/api/invitations/'.length)));return;}
      if(req.method!=='POST')fail(404,'Route not found.');
      const body=await readJson(req,['/api/request-workspace/change','/api/sales-documents/change'].includes(path)?14*1024*1024:path==='/api/gallery-change'?12*1024*1024:16384);
      if(path==='/api/public/booking-request'){send(200,await bot.run('/public/booking-request',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>bookingRequests.submitGuest(body,address)));return;}
      if(path==='/api/site-visits'){publicContactInput(body);send(200,await bot.run('/site-visits',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>siteVisits.submit(body,session(req),address)));return;}
      if(path==='/api/enquiries'){publicContactInput(body);send(200,await bot.run('/enquiries',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>siteVisits.submitGeneral(body,session(req),address)));return;}
      if(path==='/api/location/search'){
        const b=exact(body,['query']),q=text(b.query,'City',100);if(q.length<3)fail(400,'Type at least three characters.');
        await service.limit('location:'+address,120);send(200,{locations:await cities.search(q)});return;
      }
      if(path==='/api/location/current'){
        const b=exact(body,['latitude','longitude']);
        if(typeof b.latitude!=='number'||!Number.isFinite(b.latitude)||Math.abs(b.latitude)>90||typeof b.longitude!=='number'||!Number.isFinite(b.longitude)||Math.abs(b.longitude)>180)fail(400,'Location coordinates are invalid.');
        await service.limit('location:'+address,120);
        // Coarsen before forwarding; precise coordinates are never persisted or returned.
        send(200,{locations:await cities.reverse(Number((b.latitude as number).toFixed(2)),Number((b.longitude as number).toFixed(2)))});return;
      }
      if(path==='/api/signup'){send(200,await bot.run('/signup',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>service.signUp(body,address)));return;}
      if(path==='/api/signup/status'){send(200,await service.signup.status(body));return;}
      if(path==='/api/signup/verify'){send(200,await bot.run('/signup/verify',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>service.signup.verify(body,address)));return;}
      if(path==='/api/signup/complete'){const raw=await bot.run('/signup/complete',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>service.signup.finish(body,address));res.setHeader('Set-Cookie',cookie(raw));send(200,{signedIn:true});return;}
      if(path==='/api/activation/email'){send(200,await bot.run('/activation/email',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>service.activation.requestEmail(body,address)));return;}
      if(path==='/api/activation/verify-email'){send(200,await bot.run('/activation/verify-email',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>service.activation.verifyEmail(body,address)));return;}
      if(path==='/api/activation/status'){send(200,await service.activation.status(body));return;}
      if(path==='/api/activation/phone'){send(200,await bot.run('/activation/phone',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>service.activation.sendPhone(body,address)));return;}
      if(path==='/api/activation/verify-phone'){send(200,await bot.run('/activation/verify-phone',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>service.activation.verifyPhone(body,address)));return;}
      if(path==='/api/signin'||path==='/api/activate') {
        const raw=path==='/api/signin'?await bot.run('/signin',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>service.signIn(body,address,session(req))):await bot.run('/activate',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>service.activate(body,address));
        res.setHeader('Set-Cookie',cookie(raw)); send(200,{signedIn:true});return;
      }
      const csrf=String(req.headers['x-csrf-token']||'');
      if(path==='/api/sales-workspace/queue'){
        if(url.search)fail(400,'Send Sales filters in the request body.');
        send(200,await salesWorkflow.queue(session(req),body,csrf));return;
      }
      if(path==='/api/admin/customer-access'){send(200,await customerAccess.change(session(req),csrf,body));return;}
      if(path==='/api/admin/appearance'){send(200,await appearance.change(session(req),csrf,body));return;}
      if(path==='/api/admin/whatsapp/check'){exact(body,[]);send(200,await whatsapp.check(session(req),csrf));return;}
      if(path==='/api/admin/whatsapp/change'){send(200,await whatsapp.mutation(session(req),csrf,body));return;}
      if(path==='/api/admin/security'){send(200,await bot.change(session(req),csrf,body));return;}
      if(['/api/inventory/change','/api/request-workspace/change','/api/sales-workspace/change','/api/sales-documents/change','/api/sales-approvals/change','/api/request-integrations/change'].includes(path))await bot.extraLimit(session(req),csrf,path);
      if(path==='/api/inventory/change'){send(200,await inventory.change(session(req),csrf,body));return;}
      if(path==='/api/request-integrations/change'){send(200,await integrations.change(session(req),csrf,body));return;}
      if(path==='/api/sales-approvals/queue'){send(200,await approvals.queue(session(req),csrf,body));return;}
      if(path==='/api/sales-approvals/change'){send(200,await approvals.change(session(req),csrf,body));return;}
      if(path==='/api/sales-documents/change'){
        const b=exact(body,['reference','operationId','language','action','data']);
        const data=exact(b.data,['type','filename','mime','base64','remarks','documentId','versionId']);
        send(200,await salesFiles.change(session(req),csrf,{...data,action:b.action,reference:b.reference,operationId:b.operationId}));return;
      }
      if(path==='/api/sales-workspace/change'){send(200,await salesWorkflow.change(session(req),csrf,body));return;}
      if(path==='/api/request-workspace/change'){send(200,await requests.change(session(req),csrf,body));return;}
      if(path==='/api/booking-request'){send(200,await bot.run('/booking-request',body,req.headers['x-turnstile-token'],req.headers['x-bot-operation'],address,()=>bookingRequests.submit(session(req),csrf,body,address)));return;}
      if(path==='/api/admin/users/list'){send(200,await adminUsers.list(session(req),body));return;}
      if(path==='/api/admin/users/change'){send(200,await adminUsers.change(session(req),csrf,body));return;}
      if(path==='/api/admin/history'){send(200,await adminUsers.history(session(req),body));return;}
      if(path==='/api/admin/settings/read'){exact(body,[]);const s=await workspace.read(session(req),'administration');send(200,{settings:s.contactSettings,generation:s.generation});return;}
      if(path==='/api/workspace/scenario'){send(200,await workspace.scenario(session(req),csrf,body));return;}
      if(path==='/api/workspace/read'){const reporting=body as {module?:string;action?:string};if(reporting.module==='management'&&reporting.action?.startsWith('management-')){send(200,await workspace.readOnly(session(req),body));return;}await service.me(session(req));fail(410,'This financial view is no longer available on the website.');}
      if(path==='/api/sales/enquiries/change'){await service.me(session(req));fail(410,'Use the current Sales enquiry workspace.');}
      if(path==='/api/workspace/change'){const legacy=body as {module?:string;request?:{action?:string}};if(legacy.module==='workspace')fail(410,'Use the inventory plot editor.');if(legacy.module==='sales')fail(410,'Use the approved message templates in the request workspace.');send(200,websiteOperation(await workspace.change(session(req),csrf,body)));return;}
      if(path==='/api/journey/change'){const legacy=body as {action?:string;data?:{action?:string}};if(legacy.action==='enquiry')fail(410,'Use the current enquiry form or the approved messages in your request workspace.');send(200,websiteOperation(await journey.change(session(req),csrf,body)));return;}
      if(path==='/api/campaigns/change'){send(200,await campaigns.change(session(req),csrf,body));return;}
      if(path==='/api/campaigns/switch'){send(200,await campaigns.switch(session(req),csrf,body));return;}
      if(path==='/api/website/content/change'){send(200,await ventureContent.change(session(req),csrf,body));return;}
      if(path==='/api/gallery-change'){send(200,await gallery.change(session(req),csrf,body));return;}
      if(path==='/api/signout'){try{await service.signOut(session(req),csrf);}catch(e){if(!(e instanceof ApiError)||e.status!==401)throw e;}res.setHeader('Set-Cookie',cookie(''));send(200,{signedOut:true});return;}
      if(path==='/api/recover'){send(200,websiteOperation(await service.recover(session(req),csrf,body)));return;}
      if(path==='/api/actions/reserve'&&(await service.me(session(req))).role==='customer')fail(410,'Use Book Plot to send a booking request.');
      if(path.startsWith('/api/actions/')){send(200,await service.mutate(session(req),csrf,path.slice('/api/actions/'.length),body));return;}
      fail(404,'Route not found.');
    }catch(error){
      const expected=error instanceof ApiError;
      // Do not log request bodies, SQL error detail, identity values, passwords or session tokens.
      if(!expected)process.stderr.write('A server request could not complete. Review database availability and configuration.\n');
      if(!res.headersSent)send(expected?error.status:503,{message:expected?websiteText(error.message):'The result could not be confirmed. Recover the original request before trying again.',...(expected&&error.code?{code:error.code,field:error.field}:{})});
      else res.end();
    }
  });
  server.on('listening',()=>bot.start());server.on('close',()=>bot.stop());return server;
}
async function readJson(req:IncomingMessage,limit=16384):Promise<unknown> {
  let total=0; const chunks:Buffer[]=[];
  for await(const chunk of req){total+=chunk.length;if(total>limit)fail(413,'Request is too large.');chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'Invalid JSON.');}
}
async function staticFile(req:IncomingMessage,res:ServerResponse,path:string,root?:string) {
  if(!root||req.method!=='GET'){res.writeHead(404);res.end('Not found');return;}
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://maps.googleapis.com https://maps.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com; connect-src 'self' https://challenges.cloudflare.com https://*.googleapis.com https://*.gstatic.com https://*.google.com; worker-src 'self' blob:; frame-src 'self' https://challenges.cloudflare.com https://www.google.com/maps/embed; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const base=resolve(root), target=resolve(base,'.'+(path==='/'||path==='/portal'||path==='/portal/'?'/index.html':decodeURIComponent(path)));
  if(!target.startsWith(base+sep)){res.writeHead(404);res.end('Not found');return;}
  try{const raw=await readFile(target),encoded=await encodeStatic(raw,extname(target),req.headers['accept-encoding']);const mime:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};res.setHeader('Vary','Accept-Encoding');if(encoded.encoding)res.setHeader('Content-Encoding',encoded.encoding);res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream','Content-Length':encoded.bytes.length});res.end(encoded.bytes);}catch{res.writeHead(404);res.end('Not found');}
}

/** Public forms accept only curated selections; private original capture remains a separate authenticated process. */
function publicContactInput(input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Choose one of the displayed messages.');
 const remarks=(input as {remarks?:unknown}).remarks;
 if(remarks!==undefined&&remarks!==''&&!publicContactTemplate(remarks))fail(400,'Choose one of the displayed messages.','contactChoice','remarks');
}
