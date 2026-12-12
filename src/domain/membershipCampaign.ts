import {monetaryText} from './websitePresentation.ts';
export interface MembershipContent {
 image:string; positioning:string; attribution:string; ownership:string;
 benefits:{category:string;percentage:number}[]; additionalBenefits:string[];
 condition:string; support:string; disclaimer:string;
}
export const MEMBERSHIP_IMAGES=[{src:'/assets/palm-springs-resort.webp',label:'Palm Springs · Resort concept · Brochure page 4'}];
export const MEMBERSHIP_LIMITS:Record<string,number>={positioning:240,attribution:300,ownership:500,condition:1000,support:500,disclaimer:500,...Object.fromEntries([0,1,2].map(i=>['benefit'+i,200])),...Object.fromEntries([0,1,2,3,4,5].map(i=>['additional'+i,300]))};
export function safeCampaignText(value:unknown,max:number){if(typeof value!=='string'||!value.trim()||value.length>max||/[<>]/u.test(value)||monetaryText.test(value))throw Error('Use plain, amount-free campaign text within the field limit.');return value.trim();}
export function readMembership(value:unknown):MembershipContent {
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Membership content is required.');
 const v=value as Record<string,unknown>,keys=['image','positioning','attribution','ownership','benefits','additionalBenefits','condition','support','disclaimer'];
 if(Object.keys(v).some(k=>!keys.includes(k))||!MEMBERSHIP_IMAGES.some(i=>i.src===v.image))throw Error('Choose an approved brochure illustration.');
 if(!Array.isArray(v.benefits)||v.benefits.length!==3||!Array.isArray(v.additionalBenefits)||v.additionalBenefits.length!==6)throw Error('Provide three hospitality benefits and six additional benefits.');
 const benefits=v.benefits.map(item=>{if(!item||typeof item!=='object'||Object.keys(item).some(k=>!['category','percentage'].includes(k)))throw Error('Review hospitality benefits.');const b=item as Record<string,unknown>;if(typeof b.percentage!=='number'||!Number.isSafeInteger(b.percentage*100)||b.percentage<=0||b.percentage>=100)throw Error('Benefit percentages must be greater than 0 and less than 100.');return {category:safeCampaignText(b.category,200),percentage:b.percentage};});
 if(new Set(benefits.map(b=>b.category)).size!==3)throw Error('Each benefit needs a distinct category.');
 return {image:v.image as string,positioning:safeCampaignText(v.positioning,240),attribution:safeCampaignText(v.attribution,300),ownership:safeCampaignText(v.ownership,500),benefits,additionalBenefits:v.additionalBenefits.map(v=>safeCampaignText(v,300)),condition:safeCampaignText(v.condition,1000),support:safeCampaignText(v.support,500),disclaimer:safeCampaignText(v.disclaimer,500)};
}
export function membershipTranslationFields(m:MembershipContent){return {positioning:m.positioning,attribution:m.attribution,ownership:m.ownership,condition:m.condition,support:m.support,disclaimer:m.disclaimer,...Object.fromEntries(m.benefits.map((b,i)=>['benefit'+i,b.category])),...Object.fromEntries(m.additionalBenefits.map((b,i)=>['additional'+i,b]))};}
