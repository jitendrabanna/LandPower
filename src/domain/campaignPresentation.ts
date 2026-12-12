import {MEMBERSHIP_LIMITS} from './membershipCampaign.ts';
/** Optional creative fields only. Campaign lifecycle, targets and pricing stay in D03. */
import {readTranslations} from './contentTranslations.ts';
import type {ContentTranslations} from './contentTranslations.ts';
export interface CampaignPresentation { eyebrow:string; headline:string; details:string; priority:number;translations?:ContentTranslations }
export const EMPTY_PRESENTATION:CampaignPresentation = Object.freeze({eyebrow:'',headline:'',details:'',priority:0});
export function readPresentation(value:unknown):CampaignPresentation {
  if(value===undefined)return {...EMPTY_PRESENTATION};
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid campaign presentation.');
  const v=value as Record<string,unknown>;
  if(Object.keys(v).some(k=>!['eyebrow','headline','details','priority','translations'].includes(k)))throw Error('Unsupported campaign presentation field.');
  const result={...EMPTY_PRESENTATION,...v} as CampaignPresentation;
  for(const [key,max] of [['eyebrow',60],['headline',120],['details',1000]] as const){
    const text=result[key];
    if(typeof text!=='string'||text.trim().length>max||[...text].some(c=>c==='<'||c==='>'||c.charCodeAt(0)===127||(c.charCodeAt(0)<32&&!['\n','\r','\t'].includes(c)))||(key!=='details'&&/[\n\r\t]/.test(text)))throw Error(`Review ${key}: plain text, up to ${max} characters.`);
    result[key]=text.trim();
  }
  if(!Number.isSafeInteger(result.priority)||result.priority<0||result.priority>999)throw Error('Display priority must be a whole number from 0 to 999.');
  if(v.translations!==undefined)result.translations=readTranslations(v.translations,{eyebrow:120,headline:240,message:1000,details:2000,...MEMBERSHIP_LIMITS});
  return result;
}
