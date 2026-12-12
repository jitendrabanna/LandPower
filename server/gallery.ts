import {readTranslations,currentTranslations,galleryTranslationSource} from '../src/domain/contentTranslations.ts';
import sharp from 'sharp';
import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { DatabaseService } from './service.ts';
import { exact, fail, hash, text, uuid } from './security.ts';
import type { Gallery, GalleryMedia, PublicGallery, PublicGalleryMedia } from '../src/domain/gallery.ts';
import { GALLERY_CATEGORIES, MAX_GALLERY_PHOTOS, MAX_GALLERY_IMAGE_BYTES, MAX_GALLERY_IMAGE_PIXELS } from '../src/domain/gallery.ts';

export const MAX_IMAGE_BYTES=MAX_GALLERY_IMAGE_BYTES;
export async function prepareImage(bytes:Buffer,filename:string) {
  if(!bytes.length||bytes.length>MAX_IMAGE_BYTES)fail(413,'Choose an image smaller than 8 MB.');
  try {
    const options={limitInputPixels:MAX_GALLERY_IMAGE_PIXELS,failOn:'warning' as const};
    const metadata=await sharp(bytes,options).metadata();
    if(!['jpeg','png','webp'].includes(metadata.format??'')||(metadata.pages??1)>1)fail(415,'Use a single-frame JPEG, PNG or WebP image.');
    const display=await sharp(bytes,options).rotate().resize({width:1600,withoutEnlargement:true}).webp({quality:85}).toBuffer({resolveWithObject:true});
    const thumbnail=await sharp(bytes,options).rotate().resize({width:480,withoutEnlargement:true}).webp({quality:80}).toBuffer();
    return {bytes,display:display.data,thumbnail,filename:text(filename,'Filename',200),mime:'image/'+metadata.format,size:bytes.length,width:display.info.width,height:display.info.height,checksum:createHash('sha256').update(bytes).digest('hex')};
  }catch(e){if(e instanceof Error&&'status' in e)throw e;return fail(400,'This image is corrupt or cannot be decoded. Use a JPEG, PNG or WebP under 20 megapixels.');}
}
type Prepared=Awaited<ReturnType<typeof prepareImage>>;
export const mediaColumns=`id,venture_id AS "ventureId",title,caption,alt,category,position,state,cover,hero,width,height,revision,translations`;
function publicMedia(row:Omit<GalleryMedia,'url'|'thumbnail'|'original'>){const base='/api/media/'+row.id,version='?v='+row.revision;return {...row,url:base+'/display'+version,thumbnail:base+'/thumbnail'+version,original:base+'/original'+version};}
function publicProjection(row:GalleryMedia):PublicGalleryMedia {
  return {id:row.id,ventureId:row.ventureId,title:row.title,caption:row.caption,alt:row.alt,category:row.category,
    cover:row.cover,hero:row.hero,width:row.width,height:row.height,url:row.url,thumbnail:row.thumbnail,original:row.original,...(currentTranslations(row.translations,galleryTranslationSource(row))?{translations:currentTranslations(row.translations,galleryTranslationSource(row))}:{})};
}
const managed="state<>'archived' AND gallery_removed_at IS NULL";
export async function insertMedia(db:PoolClient,venture:string,actor:string,file:Prepared,meta:{title:string;caption:string;alt:string;category:string;position:number;state:string;seedKey?:string}) {
  // All API/seed association writers use the same venture lock; drafts reserve slots.
  if(!(await db.query('SELECT venture_id FROM rt_gallery_ventures WHERE venture_id=$1 FOR UPDATE',[venture])).rowCount)fail(404,'Venture gallery not found.');
  const count=Number((await db.query(`SELECT count(*) FROM rt_gallery_media WHERE venture_id=$1 AND ${managed}`,[venture])).rows[0].count);
  if(count>=MAX_GALLERY_PHOTOS)fail(409,`${count} of ${MAX_GALLERY_PHOTOS} photos. Remove a photo to add another.`);
  const id=randomUUID();
  await db.query(`INSERT INTO rt_gallery_media(id,venture_id,original,display,thumbnail,filename,mime,size,width,height,checksum,title,caption,alt,category,position,state,uploader,seed_key,provenance,published_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,CASE WHEN $17='published' THEN clock_timestamp() ELSE NULL END)`,
  [id,venture,file.bytes,file.display,file.thumbnail,file.filename,file.mime,file.size,file.width,file.height,file.checksum,meta.title,meta.caption,meta.alt,meta.category,meta.position,meta.state,actor,meta.seedKey??null,meta.seedKey?'user_supplied_photo_seeded_for_demo':'employee_upload']);
  await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor,meta.seedKey?'gallery_seed':'gallery_upload',id]);
  return id;
}
export class GalleryService {
  service:DatabaseService;
  constructor(service:DatabaseService){this.service=service;}
  async authorize(db:PoolClient,session:string,venture:string,csrf?:string){
    const actor=await this.service.actor(db,session,csrf);
    this.service.moduleAccess(actor,'campaigns',csrf===undefined?'view':'change');
    if(!['admin','marketing'].includes(actor.role)||!(await db.query('SELECT 1 FROM rt_gallery_assignments WHERE account_id=$1 AND venture_id=$2',[actor.id,venture])).rows.length)fail(403,'Gallery access is not assigned for this venture.');
    return actor;
  }
  async assignments(session:string){return this.service.transaction(async db=>{const a=await this.service.actor(db,session);this.service.moduleAccess(a,'campaigns');if(!['admin','marketing'].includes(a.role))fail(403,'Gallery access is required.');return (await db.query('SELECT venture_id AS "ventureId" FROM rt_gallery_assignments WHERE account_id=$1 ORDER BY venture_id',[a.id])).rows;});}
  async list(venture:string):Promise<PublicGallery>;
  async list(venture:string,session:string):Promise<Gallery>;
  async list(venture:string,session:string|undefined):Promise<Gallery|PublicGallery>;
  async list(venture:string,session?:string):Promise<Gallery|PublicGallery>{return this.service.transaction(async db=>{
    if(session!==undefined)await this.authorize(db,session,venture);
    const v=(await db.query('SELECT revision FROM rt_gallery_ventures WHERE venture_id=$1 FOR SHARE',[venture])).rows[0];
    if(!v)fail(404,'Venture gallery not found.');
    const rows=(await db.query(`SELECT ${mediaColumns} FROM rt_gallery_media WHERE venture_id=$1 AND ${managed} ${session===undefined?"AND state='published'":''} ORDER BY position,id ${session===undefined?'LIMIT '+MAX_GALLERY_PHOTOS:''}`,[venture])).rows;
    const media=rows.map(publicMedia);
    return session===undefined?{ventureId:venture,revision:v.revision,media:media.map(publicProjection)}:
      {ventureId:venture,revision:v.revision,media,managedCount:media.length,limit:MAX_GALLERY_PHOTOS};
  });}
  async asset(id:string,variant:string,session:string){return this.service.transaction(async db=>{
    if(!['original','display','thumbnail'].includes(variant))fail(404,'Image not found.');
    const r=(await db.query('SELECT venture_id,state,mime FROM rt_gallery_media WHERE id=$1 FOR SHARE',[uuid(id)])).rows[0];
    if(!r||r.state==='archived')fail(404,'Image not found.');
    if(r.state!=='published')await this.authorize(db,session,r.venture_id);
    const bytes=(await db.query(`SELECT ${variant} AS bytes FROM rt_gallery_media WHERE id=$1`,[id])).rows[0].bytes as Buffer;
    return {bytes,mime:variant==='original'?r.mime:'image/webp'};
  });}
  async change(session:string,csrf:string,input:unknown){
    const b=exact(input,['ventureId','operationId','expectedRevision','action','data']),venture=text(b.ventureId,'Venture',40),operation=uuid(b.operationId),action=text(b.action,'Action',30);
    const fingerprint=hash(JSON.stringify(b));
    // Authorize before decoding; a second transactional check protects revoked access.
    await this.service.transaction(db=>this.authorize(db,session,venture,csrf));
    const d=exact(b.data,action==='upload'?['filename','base64']:action==='replace'?['id','filename','base64']:action==='edit'?['id','title','caption','alt','category','state','translations']:action==='reorder'?['ids']:['id']);
    let file:Prepared|undefined;
    if(action==='upload'||action==='replace'){
      if(typeof d.base64!=='string'||d.base64.length>Math.ceil(MAX_IMAGE_BYTES/3)*4||d.base64.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(d.base64))fail(400,'Invalid image upload.');
      file=await prepareImage(Buffer.from(d.base64 as string,'base64'),text(d.filename,'Filename',200));
    }
    return this.service.transaction(async db=>{
      const a=await this.authorize(db,session,venture,csrf);
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[operation]);
      const prior=(await db.query('SELECT actor_id,fingerprint,result FROM rt_operations WHERE id=$1',[operation])).rows[0];
      if(prior){if(prior.actor_id!==a.id||prior.fingerprint!==fingerprint)fail(409,'This request was already used for different content.');return prior.result;}
      const v=(await db.query('SELECT revision FROM rt_gallery_ventures WHERE venture_id=$1 FOR UPDATE',[venture])).rows[0];
      if(!v||v.revision!==b.expectedRevision)fail(409,'Gallery changed. Refresh and review before saving your changes.');
      const publicState=async()=>JSON.stringify((await db.query("SELECT id,title,caption,alt,category,cover,hero,checksum,translations FROM rt_gallery_media WHERE venture_id=$1 AND state='published' AND gallery_removed_at IS NULL ORDER BY position,id",[venture])).rows);
      const beforePublic=await publicState();
      let target:string;
      if(action==='upload'){
        const position=(await db.query('SELECT coalesce(max(position),0)+1 AS next FROM rt_gallery_media WHERE venture_id=$1',[venture])).rows[0].next;
        target=await insertMedia(db,venture,a.id,file!,{title:'Untitled photograph',caption:'',alt:'',category:'Site views',position,state:'draft'});
      }else if(action==='reorder'){
        const ids=d.ids;if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)fail(400,'Invalid gallery order.');
        const current=(await db.query(`SELECT id FROM rt_gallery_media WHERE venture_id=$1 AND ${managed}`,[venture])).rows.map(r=>r.id);
        if(current.length!==(ids as string[]).length||current.some(id=>!(ids as string[]).includes(id)))fail(409,'Order must contain each current image once.');
        for(const [i,id] of (ids as string[]).entries())await db.query('UPDATE rt_gallery_media SET position=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1',[id,i+1]);
        target=operation;
      }else{
        target=uuid(d.id);const row=(await db.query(`SELECT id,state,translations FROM rt_gallery_media WHERE id=$1 AND venture_id=$2 AND ${managed} FOR UPDATE`,[target,venture])).rows[0];if(!row)fail(404,'Image not found in this venture.');
        if(action==='edit'){
          const title=text(d.title,'Title',120),caption=text(d.caption,'Caption',600,false),alt=text(d.alt,'Alternative text',300,false),category=text(d.category,'Category',40),state=String(d.state);
          if(!(GALLERY_CATEGORIES as readonly string[]).includes(category)||!['draft','published'].includes(state))fail(400,'Choose a valid category and visibility.');
          if(state==='published'&&!alt)fail(400,'Add alternative text before publishing.');
          let translations;try{translations=d.translations===undefined?row.translations:readTranslations(d.translations,{title:240,caption:1200,alt:600});}catch{fail(400,'Review translation fields and length limits.');}
          await db.query(`UPDATE rt_gallery_media SET title=$2,caption=$3,alt=$4,category=$5,state=$6,translations=$7,cover=CASE WHEN $6='published' THEN cover ELSE false END,hero=CASE WHEN $6='published' THEN hero ELSE false END,published_at=CASE WHEN $6='published' THEN coalesce(published_at,clock_timestamp()) ELSE published_at END WHERE id=$1`,[target,title,caption,alt,category,state,JSON.stringify(translations??null)]);
        }else if(action==='cover'||action==='hero'){
          if(row.state!=='published')fail(400,'Publish this image before choosing it.');
          await db.query(`UPDATE rt_gallery_media SET ${action}=false WHERE venture_id=$1 AND ${action}`,[venture]);
          await db.query(`UPDATE rt_gallery_media SET ${action}=true WHERE id=$1`,[target]);
        }else if(action==='remove')await db.query('UPDATE rt_gallery_media SET gallery_removed_at=clock_timestamp(),cover=false,hero=false WHERE id=$1',[target]);
        else if(action==='archive')await db.query("UPDATE rt_gallery_media SET state='archived',cover=false,hero=false WHERE id=$1",[target]);
        else if(action==='replace')await db.query('UPDATE rt_gallery_media SET original=$2,display=$3,thumbnail=$4,filename=$5,mime=$6,size=$7,width=$8,height=$9,checksum=$10,translations=NULL WHERE id=$1',[target,file!.bytes,file!.display,file!.thumbnail,file!.filename,file!.mime,file!.size,file!.width,file!.height,file!.checksum]);
        else fail(404,'Gallery action not found.');
        await db.query('UPDATE rt_gallery_media SET revision=revision+1,updated_at=clock_timestamp() WHERE id=$1',[target]);
      }
      for(const flag of ['cover','hero'])await db.query(`UPDATE rt_gallery_media SET ${flag}=true WHERE id=(SELECT id FROM rt_gallery_media WHERE venture_id=$1 AND state='published' AND gallery_removed_at IS NULL ORDER BY position,id LIMIT 1) AND NOT EXISTS(SELECT 1 FROM rt_gallery_media WHERE venture_id=$1 AND ${flag})`,[venture]);
      const revision=(await db.query('UPDATE rt_gallery_ventures SET revision=revision+1 WHERE venture_id=$1 RETURNING revision',[venture])).rows[0].revision;
      const result={id:target,revision};
      await db.query('INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[operation,a.id,'gallery',fingerprint,JSON.stringify(result)]);
      await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[a.id,'gallery_'+action,target]);
      if(beforePublic!==await publicState())await this.service.business(db,{operationId:operation,type:'gallery_updated',entity:'gallery',entityId:venture,ventureId:venture,revision,actorId:a.id});return result;
    });
  }
}
