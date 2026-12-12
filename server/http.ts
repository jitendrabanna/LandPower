import { GalleryService } from './gallery.ts';
import { JourneyService } from './journey.ts';
import { WorkspaceService } from './workspace.ts';
import { AdminUsersService } from './admin-users.ts';
import { CampaignPromotionService } from './campaign-promotion.ts';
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

export function application(service: DatabaseService, origin: string, secure: boolean, staticRoot?: string, cities:CityProvider=cityProvider()) {
  if(service.signup.provider.testOnly&&(secure||!['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)))throw Error('Simulated verification cannot run on a shared or production origin.');
  const gallery=new GalleryService(service);
  const journey=new JourneyService(service);
  const workspace=new WorkspaceService(service);
  const adminUsers=new AdminUsersService(service);
  const siteVisits=new SiteVisitService(service);
  const promotions=new CampaignPromotionService(service);
  const cookieName=secure?'__Host-radiant_session':'radiant_local_session';
  const session=(req:IncomingMessage)=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
  const cookie=(value:string)=>`${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value?28800:0}${secure?'; Secure':''}`;
  return createServer(async(req,res)=> {
    res.setHeader('Cache-Control','no-store'); res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer'); res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(self)');
    if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
    const send=(status:number,body:unknown)=> {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));};
    try {
      const url=new URL(req.url||'/',origin), path=url.pathname;
      if(!path.startsWith('/api/')) {await staticFile(req,res,path,staticRoot);return;}
      if(!['GET','POST'].includes(req.method||''))fail(405,'Method not allowed.');
      if(req.headers['sec-fetch-site']==='cross-site')fail(403,'Cross-site requests are not allowed.');
      if(req.method==='POST') {
        if(req.headers.origin!==origin)fail(403,'Request origin is not allowed.');
        if(!req.headers['content-type']?.startsWith('application/json'))fail(415,'JSON is required.');
      }
      const address=req.socket.remoteAddress||'unknown'; // Never trust a caller-supplied forwarding header.
      if(path==='/api/campaign-promotion'&&req.method==='GET'){if([...url.searchParams.keys()].some(k=>k!=='id'))fail(400,'Unsupported promotion query.');send(200,await promotions.read(url.searchParams.get('id')??undefined));return;}
      if(path==='/api/site-visits/options'&&req.method==='GET'){send(200,await siteVisits.options());return;}
      if(path==='/api/public/venture-choices'&&req.method==='GET'){if(url.search)fail(400,'Unsupported venture query.');send(200,await siteVisits.choices());return;}
      if(path==='/api/sales/enquiries'&&req.method==='GET'){send(200,await workspace.salesInbox(session(req)));return;}
      if(path==='/api/registration-options'&&req.method==='GET'){const channels=channelsFor(service.activation.provider);send(200,{verificationAvailable:channels.length===2,channels,policy:SIGNUP_POLICY,activationPolicy:ACTIVATION_POLICY,simulatedVerification:!!service.signup.provider.testOnly,locationAvailable:cities.configured});return;}
      if(path==='/api/customer-directory'&&req.method==='GET'){send(200,await service.customerDirectory(session(req),url.searchParams.get('q')||'',url.searchParams.get('page')||'1'));return;}
      if(path==='/api/workspace'&&req.method==='GET'){send(200,await workspace.read(session(req),url.searchParams.get('module')));return;}
      if(path.startsWith('/api/ventures/')&&req.method==='GET'){send(200,await journey.venture(path.slice('/api/ventures/'.length)));return;}
      if(path==='/api/journey/quote'&&req.method==='GET'){send(200,await journey.quote(session(req),url.searchParams.get('plot')||'',url.searchParams.get('plan')||undefined,url.searchParams.get('venture')??'grove'));return;}
      if(path==='/api/journey/account'&&req.method==='GET'){send(200,await journey.account(session(req),url.searchParams.get('purchase')||undefined));return;}
      if(path==='/api/gallery/assignments'&&req.method==='GET'){send(200,await gallery.assignments(session(req)));return;}
      if(path.startsWith('/api/gallery/')&&req.method==='GET'){send(200,await gallery.list(path.slice('/api/gallery/'.length),url.searchParams.has('manage')?session(req):undefined));return;}
      if(path.startsWith('/api/media/')&&req.method==='GET'){const [, , ,id,variant]=path.split('/');const asset=await gallery.asset(id,variant,session(req));res.writeHead(200,{'Content-Type':asset.mime});res.end(asset.bytes);return;}
      if(path==='/api/catalogue'&&req.method==='GET'){send(200,await service.catalogue());return;}
      if(path==='/api/session'&&req.method==='GET'){send(200,await service.me(session(req)));return;}
      if(path.startsWith('/api/admin/users/')&&req.method==='GET'){send(200,await adminUsers.detail(session(req),path.slice('/api/admin/users/'.length)));return;}
      if(path==='/api/customers'&&req.method==='GET'){send(200,await service.customers(session(req),url.searchParams.get('q')||''));return;}
      if(path==='/api/reservations'&&req.method==='GET'){send(200,await service.reservations(session(req)));return;}
      if(path.startsWith('/api/outcomes/')&&req.method==='GET'){send(200,await service.outcome(session(req),path.slice('/api/outcomes/'.length)));return;}
      if(path.startsWith('/api/invitations/')&&req.method==='GET'){send(200,await service.invitation(session(req),path.slice('/api/invitations/'.length)));return;}
      if(req.method!=='POST')fail(404,'Route not found.');
      const body=await readJson(req,path==='/api/gallery-change'?12*1024*1024:16384);
      if(path==='/api/site-visits'){send(200,await siteVisits.submit(body,session(req),address));return;}
      if(path==='/api/enquiries'){send(200,await siteVisits.submitGeneral(body,session(req),address));return;}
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
      if(path==='/api/signup'){send(200,await service.signUp(body,address));return;}
      if(path==='/api/signup/status'){send(200,await service.signup.status(body));return;}
      if(path==='/api/signup/verify'){send(200,await service.signup.verify(body,address));return;}
      if(path==='/api/signup/complete'){const raw=await service.signup.finish(body,address);res.setHeader('Set-Cookie',cookie(raw));send(200,{signedIn:true});return;}
      if(path==='/api/activation/email'){send(200,await service.activation.requestEmail(body,address));return;}
      if(path==='/api/activation/verify-email'){send(200,await service.activation.verifyEmail(body,address));return;}
      if(path==='/api/activation/status'){send(200,await service.activation.status(body));return;}
      if(path==='/api/activation/phone'){send(200,await service.activation.sendPhone(body,address));return;}
      if(path==='/api/activation/verify-phone'){send(200,await service.activation.verifyPhone(body,address));return;}
      if(path==='/api/signin'||path==='/api/activate') {
        const raw=path==='/api/signin'?await service.signIn(body,address,session(req)):await service.activate(body,address);
        res.setHeader('Set-Cookie',cookie(raw)); send(200,{signedIn:true});return;
      }
      const csrf=String(req.headers['x-csrf-token']||'');
      if(path==='/api/admin/users/list'){send(200,await adminUsers.list(session(req),body));return;}
      if(path==='/api/admin/users/change'){send(200,await adminUsers.change(session(req),csrf,body));return;}
      if(path==='/api/admin/history'){send(200,await adminUsers.history(session(req),body));return;}
      if(path==='/api/admin/settings/read'){exact(body,[]);const s=await workspace.read(session(req),'administration');send(200,{settings:s.contactSettings,generation:s.generation});return;}
      if(path==='/api/workspace/scenario'){send(200,await workspace.scenario(session(req),csrf,body));return;}
      if(path==='/api/workspace/read'){send(200,await workspace.readOnly(session(req),body));return;}
      if(path==='/api/sales/enquiries/change'){send(200,await workspace.salesChange(session(req),csrf,body));return;}
      if(path==='/api/workspace/change'){send(200,await workspace.change(session(req),csrf,body));return;}
      if(path==='/api/journey/change'){send(200,await journey.change(session(req),csrf,body));return;}
      if(path==='/api/gallery-change'){send(200,await gallery.change(session(req),csrf,body));return;}
      if(path==='/api/signout'){try{await service.signOut(session(req),csrf);}catch(e){if(!(e instanceof ApiError)||e.status!==401)throw e;}res.setHeader('Set-Cookie',cookie(''));send(200,{signedOut:true});return;}
      if(path==='/api/recover'){send(200,await service.recover(session(req),csrf,body));return;}
      if(path.startsWith('/api/actions/')){send(200,await service.mutate(session(req),csrf,path.slice('/api/actions/'.length),body));return;}
      fail(404,'Route not found.');
    }catch(error){
      const expected=error instanceof ApiError;
      // Do not log request bodies, SQL error detail, identity values, passwords or session tokens.
      if(!expected)process.stderr.write('A server request could not complete. Review database availability and configuration.\n');
      if(!res.headersSent)send(expected?error.status:503,{message:expected?error.message:'The result could not be confirmed. Recover the original request before trying again.',...(expected&&error.code?{code:error.code,field:error.field}:{})});
      else res.end();
    }
  });
}
async function readJson(req:IncomingMessage,limit=16384):Promise<unknown> {
  let total=0; const chunks:Buffer[]=[];
  for await(const chunk of req){total+=chunk.length;if(total>limit)fail(413,'Request is too large.');chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'Invalid JSON.');}
}
async function staticFile(req:IncomingMessage,res:ServerResponse,path:string,root?:string) {
  if(!root||req.method!=='GET'){res.writeHead(404);res.end('Not found');return;}
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://maps.googleapis.com https://maps.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com; connect-src 'self' https://*.googleapis.com https://*.gstatic.com https://*.google.com; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const base=resolve(root), target=resolve(base,'.'+(path==='/'||path==='/portal'||path==='/portal/'?'/index.html':decodeURIComponent(path)));
  if(!target.startsWith(base+sep)){res.writeHead(404);res.end('Not found');return;}
  try{const raw=await readFile(target),encoded=await encodeStatic(raw,extname(target),req.headers['accept-encoding']);const mime:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};res.setHeader('Vary','Accept-Encoding');if(encoded.encoding)res.setHeader('Content-Encoding',encoded.encoding);res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream','Content-Length':encoded.bytes.length});res.end(encoded.bytes);}catch{res.writeHead(404);res.end('Not found');}
}
