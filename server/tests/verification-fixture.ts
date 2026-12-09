// Isolated test dependency only. Runtime code has no fixture OTP, mock route or bypass flag.
import { randomBytes, randomUUID } from 'node:crypto';
import type { VerificationProvider } from '../customer-providers.ts';
import type { DatabaseService } from '../service.ts';
export class FixtureVerification implements VerificationProvider {
  configured=true; available=true; deliveries:{sid:string;channel:string;destination:string}[]=[];
  async send(channel:'email'|'sms',destination:string){if(!this.available)throw new Error('Fixture delivery unavailable');const sid='VE'+randomBytes(16).toString('hex');this.deliveries.push({sid,channel,destination});return sid;}
  async check(sid:string,code:string,destination:string){return this.available&&code==='246810'&&this.deliveries.some(d=>d.sid===sid&&d.destination===destination);}
}
export async function registeredCustomer(service:DatabaseService,input:unknown,address:string){
  const b=input as {customer:Record<string,string>;password:string;acknowledge:boolean},flowToken=randomBytes(32).toString('hex');
  await service.activation.register({...b,customer:{location:'Fictional City, India',...b.customer},operationId:randomUUID(),flowToken},address);
  await service.activation.verifyEmail({email:b.customer.email,code:'246810',flowToken},address);
  await service.activation.sendPhone({flowToken,operationId:randomUUID()},address);
  await service.activation.verifyPhone({flowToken,code:'246810'},address);
  return service.activate({flowToken,operationId:randomUUID()},address);
}
