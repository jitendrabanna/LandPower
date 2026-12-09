// Test dependency injection only. Runtime configuration cannot select this adapter.
import { randomBytes } from 'node:crypto';
import type { VerificationProvider, VerificationChannel } from '../customer-providers.ts';
export class SignupFixture implements VerificationProvider {
  configured=true;testOnly=true;available=true;channels:VerificationChannel[]=['email','sms'];
  deliveries:{sid:string;channel:VerificationChannel;destination:string;code:string;cancelled:boolean}[]=[];
  async send(channel:VerificationChannel,destination:string){if(!this.available)throw Error('Isolated delivery failure');const d={sid:'VE'+randomBytes(16).toString('hex'),channel,destination,code:String(400000+this.deliveries.length),cancelled:false};this.deliveries.push(d);return d.sid;}
  async check(sid:string,code:string,destination:string){return this.available&&this.deliveries.some(d=>d.sid===sid&&d.code===code&&d.destination===destination&&!d.cancelled);}
  async cancel(sid:string){const d=this.deliveries.find(d=>d.sid===sid);if(d)d.cancelled=true;}
}
