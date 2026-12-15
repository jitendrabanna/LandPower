import {useEffect,useState} from 'react';
import {api} from '../portal/api.ts';
import {usePublicText} from './usePublicText.ts';
import {useNearContent} from './useDeferredContent.ts';
import {GalleryImage,useGallery} from './GalleryMedia.tsx';
import {Icon} from './Icon.tsx';
import {PUBLIC_DEVELOPMENTS} from '../domain/publicMarketing.ts';
import type {VentureListing} from '../domain/ventureListings.ts';
export type {VentureListing} from '../domain/ventureListings.ts';
export function useVentureListings(){
 const [items,setItems]=useState<VentureListing[]>([]),[error,setError]=useState(false);
 useEffect(()=>{let alive=true;const load=()=>void api<VentureListing[]>('/website/ventures').then(v=>{if(alive){setItems(v);setError(false);}}).catch(()=>{if(alive)setError(true);});load();window.addEventListener('focus',load);return()=>{alive=false;window.removeEventListener('focus',load);};},[]);
 return {items,error};
}
export function VentureProjectCard({venture:v}:{venture:VentureListing}){
 const t=usePublicText(),near=useNearContent<HTMLElement>(),{gallery}=useGallery(v.id,near.active),cover=gallery?.media.find(m=>m.cover)??gallery?.media[0];
 const statusLabel=PUBLIC_DEVELOPMENTS.find(item=>item.id===v.status)?.statusLabel;
 return <article ref={near.ref} className="lp-project-card"><a className="lp-card-photo" href={v.route} tabIndex={-1} aria-hidden="true">{cover?<GalleryImage media={cover}/>:<div className="phase-image-empty">{t(v.name)}</div>}{statusLabel&&<span>{t(statusLabel)}</span>}</a><div className="lp-card-body"><p className="lp-eyebrow">{t('Residential plots')}</p><h3><a href={v.route}>{t(v.name)}</a></h3><div className="lp-card-bottom"><span><Icon name="pin" />{t(v.location)}</span><a href={v.route}>{t('View venture')}</a></div></div></article>;
}
