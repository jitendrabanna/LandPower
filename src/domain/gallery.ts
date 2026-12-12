export const GALLERY_CATEGORIES = ['Site views','Entrance','Roads'] as const;
export const MAX_GALLERY_PHOTOS = 10;
export const MAX_GALLERY_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_GALLERY_IMAGE_PIXELS = 20_000_000;
export const GALLERY_MIME_TYPES = ['image/jpeg','image/png','image/webp'] as const;
export interface GalleryMedia {
  /** Website projection only; original editorial content remains on the server. */
  contentRestricted?:boolean;
  translations?:import('./contentTranslations.ts').ContentTranslations;
  id:string; ventureId:string; title:string; caption:string; alt:string; category:string;
  position:number; state:'draft'|'published'|'archived'; cover:boolean; hero:boolean;
  width:number; height:number; revision:number; url:string; thumbnail:string; original:string;
}
export type PublicGalleryMedia = Omit<GalleryMedia,'state'|'position'|'revision'|'translations'> & {translations?:import('./contentTranslations.ts').PublicTranslations};
export interface PublicGallery { ventureId:string; revision:number; media:PublicGalleryMedia[] }
export interface Gallery { ventureId:string; revision:number; media:GalleryMedia[]; managedCount:number; limit:number }
export function gallerySlots(managed: number, pending = 0) { return Math.max(0, MAX_GALLERY_PHOTOS - managed - pending); }
export const RIVER_ROUTE='#projects/river-oaks-phase-ii';
export function bookingReturn(value:unknown):string|null {
  return typeof value==='string'&&/^RO-\d{3}$/.test(value)&&Number(value.slice(3))>=1&&Number(value.slice(3))<=143?value:null;
}
