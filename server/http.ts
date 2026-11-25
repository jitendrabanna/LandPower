import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { ApiError, fail } from './security.ts';
import type { DatabaseService } from './service.ts';

export function application(service: DatabaseService, origin: string, secure: boolean, staticRoot?: string) {
  const cookieName=secure?'__Host-radiant_session':'radiant_local_session';
  const session=(req:IncomingMessage)=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
  const cookie=(value:string)=>`${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value?28800:0}${secure?'; Secure':''}`;
  return createServer(async(req,res)=> {
    res.setHeader('Cache-Control','no-store'); res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer'); res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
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
      if(path==='/api/catalogue'&&req.method==='GET'){send(200,await service.catalogue());return;}
      if(path==='/api/session'&&req.method==='GET'){send(200,await service.me(session(req)));return;}
      if(path==='/api/customers'&&req.method==='GET'){send(200,await service.customers(session(req),url.searchParams.get('q')||''));return;}
      if(path==='/api/reservations'&&req.method==='GET'){send(200,await service.reservations(session(req)));return;}
      if(path.startsWith('/api/outcomes/')&&req.method==='GET'){send(200,await service.outcome(session(req),path.slice('/api/outcomes/'.length)));return;}
      if(path.startsWith('/api/invitations/')&&req.method==='GET'){send(200,await service.invitation(session(req),path.slice('/api/invitations/'.length)));return;}
      if(req.method!=='POST')fail(404,'Route not found.');
      const body=await readJson(req);
      if(path==='/api/signin'||path==='/api/signup'||path==='/api/activate') {
        const raw=path==='/api/signin'?await service.signIn(body,address):path==='/api/signup'?await service.signUp(body,address):await service.activate(body,address);
        res.setHeader('Set-Cookie',cookie(raw)); send(200,{signedIn:true});return;
      }
      const csrf=String(req.headers['x-csrf-token']||'');
      if(path==='/api/signout'){await service.signOut(session(req),csrf);res.setHeader('Set-Cookie',cookie(''));send(200,{signedOut:true});return;}
      if(path==='/api/recover'){send(200,await service.recover(session(req),csrf,body));return;}
      if(path.startsWith('/api/actions/')){send(200,await service.mutate(session(req),csrf,path.slice('/api/actions/'.length),body));return;}
      fail(404,'Route not found.');
    }catch(error){
      const expected=error instanceof ApiError;
      // Do not log request bodies, SQL error detail, identity values, passwords or session tokens.
      if(!expected)process.stderr.write('A server request could not complete. Review database availability and configuration.\n');
      if(!res.headersSent)send(expected?error.status:503,{message:expected?error.message:'The result could not be confirmed. Recover the original request before trying again.'});
      else res.end();
    }
  });
}
async function readJson(req:IncomingMessage):Promise<unknown> {
  let total=0; const chunks:Buffer[]=[];
  for await(const chunk of req){total+=chunk.length;if(total>16384)fail(413,'Request is too large.');chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'Invalid JSON.');}
}
async function staticFile(req:IncomingMessage,res:ServerResponse,path:string,root?:string) {
  if(!root||req.method!=='GET'){res.writeHead(404);res.end('Not found');return;}
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const base=resolve(root), target=resolve(base,'.'+(path==='/'||path==='/portal'||path==='/portal/'?'/index.html':decodeURIComponent(path)));
  if(!target.startsWith(base+sep)){res.writeHead(404);res.end('Not found');return;}
  try{const bytes=await readFile(target);const mime:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404);res.end('Not found');}
}
