export const GALLERY_CATEGORIES = ['Site views','Entrance','Roads'] as const;
export interface GalleryMedia {
  id:string; ventureId:string; title:string; caption:string; alt:string; category:string;
  position:number; state:'draft'|'published'|'archived'; cover:boolean; hero:boolean;
  width:number; height:number; revision:number; url:string; thumbnail:string; original:string;
}
export interface Gallery { ventureId:string; revision:number; media:GalleryMedia[] }
export const RIVER_ROUTE='#projects/river-oaks-phase-ii';
export function bookingReturn(value:unknown):string|null {
  return typeof value==='string'&&/^RO-\d{3}$/.test(value)&&Number(value.slice(3))>=1&&Number(value.slice(3))<=143?value:null;
}
