import type {Campaign,DemoState} from './types.ts';
import {activationRequirements} from './marketing.ts';
import {eligiblePromotion,promotionCopy,promotionVenture,selectPromotion} from './campaignPromotion.ts';
import {monetaryText} from './websitePresentation.ts';
import {readCampaign} from '../persistence/marketingStorage.ts';

/** Staff-only projection. Public endpoints continue to use eligiblePromotion. */
export function campaignAdministration(state:DemoState,c:Campaign){
 const restricted=!!c.legacyOfferId||monetaryText.test(JSON.stringify(c));
 const venture=promotionVenture(state,c.ventureId);
 const ventureName=state.catalog.ventures.find(v=>v.id===c.ventureId)?.name??'Unassigned venture';
 const requirements=activationRequirements(c,state);
 let preview=null;
 try{readCampaign(c);if(!monetaryText.test(JSON.stringify(c))&&!requirements.length)preview=promotionCopy(state,c);}catch{/* Incomplete records retain their identity and review reason. */}
 const eligible=!!eligiblePromotion(state,c),selected=selectPromotion(state).promotion?.id===c.id;
 const reason=restricted?'Original operational campaign retained. Its source and publication controls are protected in this website editor.'
  :requirements.length?requirements.join(' ')
  :!venture?'Choose a venture with a public overview.'
  :!eligiblePromotion(state,{...c,status:'Active'})?'The associated venture must be published and the campaign must satisfy its availability requirements.'
  :c.status==='Ended'?'This campaign has ended and is read-only.'
  :c.status!=='Active'?'Switch on to make this saved campaign eligible for display.'
  :selected?'Selected for the landing-page popup. Session dismissal still applies.'
  :'Eligible; a higher-priority campaign is selected for the landing-page popup.';
 return {id:c.id,title:monetaryText.test(c.title)?'Campaign content needs review':c.title,status:c.status,revision:c.revision,
  venture,ventureName,placement:venture?'Landing page':null,restricted,reason,eligible,selected,preview,
  canActivate:!restricted&&!requirements.length&&!!eligiblePromotion(state,{...c,status:'Active'})&&['Draft','Paused'].includes(c.status)};
}
export type CampaignAdministration=ReturnType<typeof campaignAdministration>;
