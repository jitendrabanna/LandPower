import {WhatsAppService} from './whatsapp.ts';
import {WhatsAppWorker} from './whatsapp-worker.ts';
import {config} from './config.ts';
import {DatabaseService} from './service.ts';
import {OutboundWorker} from './outbound-worker.ts';
const c=config(),service=new DatabaseService(c.pool,c.secrets),worker=new OutboundWorker(service),whatsapp=new WhatsAppService(service,c.origin),waWorker=new WhatsAppWorker(whatsapp);
try{
 if(process.env.OUTBOUND_WORKER_ENABLED!=='yes')throw Error('Outbound worker is disabled.');
 if(!Object.values(service.outbound).some(a=>a?.configured)&&!whatsapp.config.configured)throw Error('No contracted outbound provider adapter is configured.');
 let dispatched=0,reconciled=0;for(let n=0;n<10;n++){if(!await worker.runOnce())break;dispatched++;}for(let n=0;n<10;n++){if(!await worker.pollOnce())break;reconciled++;}let whatsappProcessed=0;await waWorker.retain();for(let n=0;n<10;n++){if(!await waWorker.runOnce())break;whatsappProcessed++;}console.log(JSON.stringify({processed:dispatched,reconciled,whatsappProcessed}));
}catch{process.exitCode=1;console.error('Outbound worker did not complete. Check the disabled-by-default control and configured provider contracts. No private payload was logged.');}finally{await c.pool.end();}
