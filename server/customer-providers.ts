import { ApiError, fail } from './security.ts';

export type VerificationChannel = 'email'|'sms';
export interface VerificationProvider {
  readonly configured: boolean;
  readonly channels?: readonly VerificationChannel[];
  readonly testOnly?: boolean;
  cancel?(sid:string):Promise<void>;
  send(channel: VerificationChannel, destination: string): Promise<string>;
  check(sid: string, code: string, destination: string): Promise<boolean>;
}
export function channelsFor(provider:VerificationProvider):VerificationChannel[]{return provider.configured?[...(provider.channels??['email','sms'])]:[];}

/** Real provider boundary. There is deliberately no runtime mock code or delivery fallback. */
export function verificationProvider(env: NodeJS.ProcessEnv = process.env, request: typeof fetch = fetch): VerificationProvider {
  if(env.VERIFICATION_PROVIDER&&env.VERIFICATION_PROVIDER!=='twilio')throw Error('Only the real Twilio verification adapter is permitted by runtime configuration.');
  const service = env.TWILIO_VERIFY_SERVICE_SID || '', key = env.TWILIO_API_KEY || '', secret = env.TWILIO_API_SECRET || '';
  const enabled=[...new Set((env.TWILIO_VERIFY_CHANNELS??'email,sms').split(',').map(x=>x.trim()).filter(x=>x==='email'||x==='sms'))] as VerificationChannel[];
  const configured = /^VA[a-f\d]{32}$/i.test(service) && /^SK[a-f\d]{32}$/i.test(key) && !!secret&&enabled.length>0;
  const call = async (path: string, fields: Record<string,string>) => {
    if (!configured) fail(503,'Email and phone verification are not configured. Please contact the site administrator.');
    try {
      const response = await request(`https://verify.twilio.com/v2/Services/${service}/${path}`, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},
        body:new URLSearchParams(fields),
      });
      if (response.status === 404 && (path === 'VerificationCheck'||path.startsWith('Verifications/'))) return null;
      if (response.status === 429) fail(429,'Too many verification attempts. Wait before requesting another code.');
      if (!response.ok) fail(503,'The verification provider could not confirm this request. Please retry later.');
      return await response.json() as {sid?:string;status?:string;to?:string;service_sid?:string};
    } catch(error) {
      if (error instanceof ApiError) throw error;
      fail(503,'The verification provider is unavailable. No verification has been recorded.');
    }
  };
  return {
    configured,channels:configured?enabled:[],
    async cancel(sid){
      if(!/^VE[a-f\d]{32}$/i.test(sid))fail(400,'Request a new verification code.');
      const r=await call('Verifications/'+sid,{Status:'canceled'});
      if(r&&(r.sid!==sid||r.service_sid!==service||r.status!=='canceled'))fail(503,'The previous code could not be safely replaced.');
    },
    async send(channel,destination) {
      if(!enabled.includes(channel))fail(503,'This verification channel is not configured.');
      const result = await call('Verifications',{To:destination,Channel:channel});
      if (!result || !/^VE[a-f\d]{32}$/i.test(result.sid || '') || result.status!=='pending' || result.service_sid!==service || result.to?.toLowerCase()!==destination.toLowerCase()) fail(503,'The verification response could not be confirmed.');
      return result!.sid!;
    },
    async check(sid,code,destination) {
      if (!/^VE[a-f\d]{32}$/i.test(sid)) fail(400,'Request a new verification code.');
      const result = await call('VerificationCheck',{VerificationSid:sid,Code:code});
      return !!result && result.sid===sid && result.service_sid===service && result.to?.toLowerCase()===destination.toLowerCase() && result.status==='approved';
    },
  };
}

export interface CityProvider { readonly configured:boolean; search(text:string):Promise<string[]>; reverse(lat:number,lon:number):Promise<string[]> }
export function cityProvider(env:NodeJS.ProcessEnv=process.env, request:typeof fetch=fetch):CityProvider {
  const key=env.GEOAPIFY_API_KEY||'';
  const call=async(path:string,params:Record<string,string>)=>{
    if(!key)fail(503,'Location suggestions are not configured. Enter your city, state and country manually.');
    try {
      const response=await request('https://api.geoapify.com/v1/geocode/'+path+'?'+new URLSearchParams({...params,type:'city',format:'json',limit:'5',apiKey:key}),{redirect:'error',signal:AbortSignal.timeout(6000)});
      if(!response.ok)fail(503,'Location lookup is unavailable. Enter your location manually.');
      const data=await response.json() as {results?:Record<string,unknown>[]};
      if(!Array.isArray(data.results))fail(503,'Location lookup is unavailable. Enter your location manually.');
      return [...new Set(data.results!.flatMap(row=>{
        const city=row.city||row.town||row.village, parts=[city,row.state,row.country].filter((v):v is string=>typeof v==='string'&&!!v);
        if(!city||!row.country)return [];
        const label=[...new Set(parts)].join(', ');
        return label.length<=240&&![...label].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127||c==='<'||c==='>')?[label]:[];
      }))].slice(0,5);
    } catch(error) {if(error instanceof ApiError)throw error;return fail(503,'Location lookup is unavailable. Enter your location manually.');}
  };
  return {configured:!!key,search:q=>call('autocomplete',{text:q}),reverse:(lat,lon)=>call('reverse',{lat:String(lat),lon:String(lon)})};
}
