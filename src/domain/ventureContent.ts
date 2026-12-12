import {monetaryText} from './websitePresentation.ts';
export interface VenturePageContent {
 tagline:string; supportingLine:string; attribution:string; overviewHeading:string; amenitiesIntroduction:string;
 groups:{id:string;title:string;items:string[]}[];
 layout:{width:number;height:number;caption:string};
 location:{title:string;text:string;embedUrl:string};
}
export function readVenturePage(value:unknown):VenturePageContent {
 const object=(v:unknown,keys:string[]):Record<string,unknown>=>{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw Error('Use the supported venture content fields.');
  return v as Record<string,unknown>;
 };
 const text=(v:unknown,max=400)=>{if(typeof v!=='string'||!v.trim()||v.length>max||monetaryText.test(v))throw Error('Use concise project text without monetary figures.');return v.trim();};
 const p=object(value,['tagline','supportingLine','attribution','overviewHeading','amenitiesIntroduction','groups','layout','location']);
 if(!Array.isArray(p.groups)||p.groups.length<1||p.groups.length>8)throw Error('Use between one and eight project sections.');
 const groups=p.groups.map(value=>{const g=object(value,['id','title','items']);const id=text(g.id,40);if(!/^[a-z][a-z-]+$/.test(id)||!Array.isArray(g.items)||!g.items.length||g.items.length>16)throw Error('Review the project section.');return {id,title:text(g.title,100),items:g.items.map(v=>text(v,240))};});
 if(new Set(groups.map(g=>g.id)).size!==groups.length)throw Error('Project section identities must be unique.');
 const l=object(p.layout,['width','height','caption']),map=object(p.location,['title','text','embedUrl']);
 if(!Number.isInteger(l.width)||!Number.isInteger(l.height)||Number(l.width)<1||Number(l.width)>10000||Number(l.height)<1||Number(l.height)>10000)throw Error('Review layout dimensions.');
 const embedUrl=text(map.embedUrl,2000),url=new URL(embedUrl);
 if(url.origin!=='https://www.google.com'||url.pathname!=='/maps/embed'||!url.searchParams.has('pb')||url.hash||url.username||url.password)throw Error('Use an approved Google Maps reference embed.');
 return {tagline:text(p.tagline,120),supportingLine:text(p.supportingLine,140),attribution:text(p.attribution,180),overviewHeading:text(p.overviewHeading,120),amenitiesIntroduction:text(p.amenitiesIntroduction,400),groups,layout:{width:Number(l.width),height:Number(l.height),caption:text(l.caption,240)},location:{title:text(map.title,120),text:text(map.text,400),embedUrl}};
}
