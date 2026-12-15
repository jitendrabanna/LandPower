import type {DemoState,Campaign} from '../src/domain/types.ts';
import {readCampaign} from '../src/persistence/marketingStorage.ts';
import {readState} from '../src/persistence/demoStorage.ts';
import {activationRequirements} from '../src/domain/marketing.ts';
import {RADIAN_ONE_ID,radianOneFields} from '../src/config/radianOne.ts';

/** Explicit recovery only; never called by startup, reads or list reloads. */
export function recoverRadianOne(target:DemoState,source:DemoState|null,now=new Date().toISOString()){
 if(!target.catalog.marketing)throw Error('Upgrade the existing Marketing store before recovery.');
 const existing=target.catalog.marketing.campaigns.find(c=>c.id===RADIAN_ONE_ID);
 if(existing)return {state:target,changed:false,mode:'existing' as const,campaign:existing};
 const original=source?.catalog.marketing?.campaigns.find(c=>c.id===RADIAN_ONE_ID);
 const campaign:Campaign=original?readCampaign(original):{...radianOneFields(),id:RADIAN_ONE_ID,revision:0,status:'Draft',createdAt:now,updatedAt:now};
 if(campaign.kind!=='membership'||campaign.ventureId!=='palm-springs'||campaign.legacyOfferId)throw Error('The source identity is not the original Palm Springs membership campaign.');
 const missing=activationRequirements(campaign,target);if(missing.length)throw Error(missing.join(' '));
 const next=structuredClone(target);next.catalog.marketing!.campaigns.push(campaign);
 for(const entry of source?.workspace.history.filter(h=>h.entity==='campaign'&&h.entityId===RADIAN_ONE_ID)??[]){
  const recovered=structuredClone(entry);
  if(next.workspace.history.some(h=>h.id===recovered.id))throw Error('A historical operation ID conflicts with the target. Review before recovery.');
  next.workspace.history.push(recovered);
 }
 for(const entry of source?.workspace.marketingSaves.filter(s=>s.value.id===RADIAN_ONE_ID)??[]){
  if(next.workspace.marketingSaves.some(s=>s.requestId===entry.requestId))throw Error('A saved campaign operation conflicts with the target. Review before recovery.');
  next.workspace.marketingSaves.push(structuredClone(entry));
 }
 if(next.workspace.history.length>50)throw Error('Recovery would exceed the existing history capacity. Archive and review history before recovery; nothing was discarded.');
 next.revision++;readState(JSON.stringify(next));
 return {state:next,changed:true,mode:original?'original-record' as const:'reconstructed-draft' as const,campaign};
}
