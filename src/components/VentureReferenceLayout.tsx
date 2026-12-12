import {CurrentOffer} from './CurrentOffer.tsx';
import type {WebsiteBrowse} from '../domain/websiteViews.ts';
import {VentureLayoutViewer} from './VentureLayoutViewer.tsx';
import {usePublicText} from './usePublicText.ts';
import {useState} from 'react';
import {SiteVisitDialog} from './SiteVisitDialog.tsx';
import {GeneralEnquiryDialog} from './GeneralEnquiryDialog.tsx';
import {GalleryImage,useGallery} from './GalleryMedia.tsx';
export function VentureReferenceLayout({data,campaignId='',pending=false,error='',onRetry=()=>{}}:{data:WebsiteBrowse;campaignId?:string;pending?:boolean;error?:string;onRetry?:()=>void}){
 const t=usePublicText(),[action,setAction]=useState<'visit'|'enquiry'|null>(null),{gallery}=useGallery(data.venture.id);
 const page=data.presentation?.page,image=gallery?.media.find(m=>!m.hero&&!m.cover),v=data.venture;
 if(!page||!v.layoutImage)return null;
 return <><CurrentOffer data={data} campaignId={campaignId} plotId="" pending={pending} error={error} onRetry={onRetry} onVisit={()=>setAction('visit')}/><section className="phase-section" id="venture-plots"><h2>{t('Layout & Plots')}</h2><div className="venture-reference-grid"><VentureLayoutViewer src={v.layoutImage} name={v.name} width={page.layout.width} height={page.layout.height}/><aside className="venture-reference-actions"><p className="lp-eyebrow">{t('Find your space')}</p><h3>{t('Explore {name}',{name:v.name})}</h3><p>{t(page.layout.caption)}</p><button className="lp-button" onClick={()=>setAction('enquiry')}>{t('Enquire About Plot Options')}</button><button className="lp-button lp-button-outline" onClick={()=>setAction('visit')}>{t('Book a Site Visit')}</button>{image&&<figure><GalleryImage media={image}/><figcaption>{t(image.title)}</figcaption></figure>}</aside></div>
 {action==='visit'&&<SiteVisitDialog ventureId={v.id} campaignId={campaignId||data.campaigns.find(c=>c.kind==='membership')?.id} context={v.name} onClose={()=>setAction(null)}/>}
 {action==='enquiry'&&<GeneralEnquiryDialog ventureId={v.id} campaignId={campaignId||data.campaigns.find(c=>c.kind==='membership')?.id} context={v.name} onClose={()=>setAction(null)}/>}
 </section></>;
}
