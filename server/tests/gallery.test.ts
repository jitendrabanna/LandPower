import {after,before,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import sharp from 'sharp';
import {Pool} from 'pg';
import {DatabaseService} from '../service.ts';
import {GalleryService,prepareImage} from '../gallery.ts';
import {ApiError,passwordHash,protection} from '../security.ts';
import {grantRuntime} from '../permissions.ts';
import {application} from '../http.ts';
import {newState} from '../../src/domain/booking.ts';
import {galleryTranslationSource} from '../../src/domain/contentTranslations.ts';

// Destructive/legacy fixtures are confined to this uniquely named disposable database.
const name='radiant_gallery_test_'+randomBytes(8).toString('hex');
const root=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
const ownUrl=new URL(process.env.MIGRATION_DATABASE_URL!),appUrl=new URL(process.env.DATABASE_URL!);ownUrl.pathname=appUrl.pathname='/'+name;
const owner=new Pool({connectionString:ownUrl.toString()}),pool=new Pool({connectionString:appUrl.toString()});
const service=new DatabaseService(pool,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex'))),gallery=new GalleryService(service);
const password='Gallery isolated fixture passphrase 2026!',staff:Record<string,{id:string;token:string;csrf:string}>={};
let bytes:Buffer,baseline:string;
const deny=(promise:Promise<unknown>,status:number)=>assert.rejects(promise,e=>e instanceof ApiError&&e.status===status);
const state=async()=>JSON.stringify((await owner.query('SELECT state FROM rt_demo_journey WHERE id=1')).rows[0].state);
const body=async(action:string,data:unknown,ventureId='grove')=>({ventureId,operationId:randomUUID(),expectedRevision:(await gallery.list(ventureId,staff.marketing.token)).revision,action,data});
const change=async(action:string,data:unknown,venture='grove')=>gallery.change(staff.marketing.token,staff.marketing.csrf,await body(action,data,venture));
const upload=()=>change('upload',{filename:'fixture.png',base64:bytes.toString('base64')});
const publish=async(id:string,category='Site views')=>change('edit',{id,title:'Approved site photograph',caption:'Preserved caption',alt:'Site photograph for an isolated test',category,state:'published'});
const fill=async(count:number,published=false)=>{const ids:string[]=[];for(let i=0;i<count;i++){const r=await upload();ids.push(r.id);if(published)await publish(r.id,i%2?'Roads':'Entrance');}return ids;};
before(async()=>{
 assert.equal(new URL(process.env.MIGRATION_DATABASE_URL!).pathname,'/postgres');assert.match(name,/^radiant_gallery_test_[a-f\d]{16}$/);await root.query(`CREATE DATABASE "${name}"`);
 for(const f of ['schema.sql','phase2.sql','customer-verification.sql','site-visits.sql','simplified-signup.sql','account-access.sql','admin-users.sql','gallery-capacity.sql','public-translations.sql','account-contacts.sql','bot-protection.sql','request-workspace.sql','sales-workspace.sql','request-integrations.sql','whatsapp.sql','whatsapp-routing.sql'])await owner.query(readFileSync(new URL('../'+f,import.meta.url),'utf8'));
 const db=await owner.connect();try{await grantRuntime(db);}finally{db.release();}
 await owner.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1)',[JSON.stringify(newState('gallery-preservation'))]);baseline=await state();
 await owner.query("INSERT INTO rt_gallery_ventures(venture_id) VALUES('grove'),('meadows')");
 for(const role of ['marketing','admin','sales']){const id=randomUUID();await owner.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$2,$4)',[id,role,await passwordHash(password),'Duplicate display name']);const token=await service.signIn({login:role,password,entry:'employee'},randomUUID());staff[role]={id,token,csrf:(await service.me(token)).csrf};}
 await owner.query("INSERT INTO rt_gallery_assignments(account_id,venture_id) VALUES($1,'grove'),($2,'grove'),($2,'meadows')",[staff.marketing.id,staff.admin.id]);
 bytes=await sharp({create:{width:80,height:60,channels:3,background:'#256e47'}}).png().toBuffer();
});
beforeEach(async()=>{assert.match(name,/^radiant_gallery_test_[a-f\d]{16}$/);await owner.query('TRUNCATE rt_gallery_media');});
after(async()=>{assert.equal(await state(),baseline);await pool.end();await owner.end();assert.match(name,/^radiant_gallery_test_[a-f\d]{16}$/);await root.query(`DROP DATABASE "${name}"`);await root.end();});

test('I2-04 scoped permission and narrow public DTO; current role, assignment and CSRF are authoritative',async()=>{
 assert.deepEqual(await gallery.assignments(staff.marketing.token),[{ventureId:'grove'}]);await gallery.list('meadows',staff.admin.token);
 await deny(gallery.list('grove',''),401);await deny(gallery.list('grove',staff.sales.token),403);await deny(gallery.list('meadows',staff.marketing.token),403);
 const r=await upload(),b=await body('remove',{id:r.id});
 await deny(gallery.change(staff.sales.token,staff.sales.csrf,b),403);await deny(gallery.change(staff.marketing.token,'wrong',b),403);await deny(gallery.change(staff.marketing.token,staff.marketing.csrf,{...b,ventureId:'meadows'}),403);
 await deny(gallery.change(staff.admin.token,staff.admin.csrf,{...b,ventureId:'meadows',expectedRevision:1}),404);
 await publish(r.id);const p=await gallery.list('grove');
 assert.deepEqual(Object.keys(p).sort(),['media','revision','ventureId']);
 assert.deepEqual(Object.keys(p.media[0]).sort(),['alt','caption','category','cover','height','hero','id','original','thumbnail','title','url','ventureId','width']);
 await owner.query('DELETE FROM rt_gallery_assignments WHERE account_id=$1',[staff.marketing.id]);await deny(gallery.change(staff.marketing.token,staff.marketing.csrf,b),403);
 await owner.query("INSERT INTO rt_gallery_assignments(account_id,venture_id) VALUES($1,'grove')",[staff.marketing.id]);
});
test('I2-04 drafts reserve all ten slots, per-venture capacity is independent and publication cannot bypass it',async()=>{
 const ids=await fill(10);const g=await gallery.list('grove',staff.marketing.token);assert.equal(g.managedCount,10);assert.equal((await gallery.list('grove')).media.length,0);
 await deny(upload(),409);await publish(ids[0]);assert.equal((await gallery.list('grove')).media.length,1);
 const req={ventureId:'meadows',operationId:randomUUID(),expectedRevision:(await gallery.list('meadows',staff.admin.token)).revision,action:'upload',data:{filename:'independent.png',base64:bytes.toString('base64')}};
 await gallery.change(staff.admin.token,staff.admin.csrf,req);assert.equal((await gallery.list('meadows',staff.admin.token)).managedCount,1);
});
test('I2-04 nine photos and concurrent final-slot requests accept exactly one durable association',async()=>{
 await fill(9);const a=await body('upload',{filename:'last.png',base64:bytes.toString('base64')}),b={...a,operationId:randomUUID()};
 const results=await Promise.allSettled([gallery.change(staff.marketing.token,staff.marketing.csrf,a),gallery.change(staff.marketing.token,staff.marketing.csrf,b)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal((await gallery.list('grove',staff.marketing.token)).managedCount,10);
 const failed=results.find(r=>r.status==='rejected') as PromiseRejectedResult;assert.equal(failed.reason.status,409);assert.equal((await owner.query('SELECT count(*)::int n FROM rt_operations WHERE id=ANY($1::uuid[])',[[a.operationId,b.operationId]])).rows[0].n,1);
});
test('I2-04 double clicks/recovery replay once and never reinstall a later removed association',async()=>{
 const req=await body('upload',{filename:'duplicate.png',base64:bytes.toString('base64')});const [a,b]=await Promise.all([gallery.change(staff.marketing.token,staff.marketing.csrf,req),gallery.change(staff.marketing.token,staff.marketing.csrf,req)]);assert.deepEqual(a,b);
 await publish(a.id);await change('remove',{id:a.id});const before=await gallery.list('grove',staff.marketing.token);
 assert.deepEqual(await gallery.change(staff.marketing.token,staff.marketing.csrf,req),a);assert.deepEqual(await gallery.list('grove',staff.marketing.token),before);assert.equal(before.managedCount,0);
 await deny(gallery.change(staff.marketing.token,staff.marketing.csrf,{...req,data:{...req.data as object,filename:'different.png'}}),409);
});
test('I2-04 removal retains published shared URLs/bytes, other venture assets, captions and publication evidence',async()=>{
 const ids=await fill(3,true),before=(await owner.query('SELECT id,checksum,title,caption,category,position,state,published_at,original FROM rt_gallery_media ORDER BY position')).rows;
 const removed=ids[1],url=(await gallery.list('grove')).media[1].original;
 await change('remove',{id:removed});assert.equal((await gallery.list('grove')).media.some(m=>m.id===removed),false);
 assert.ok((await gallery.asset(removed,'original','')).bytes.equals(bytes));assert.ok(url.includes(removed));
 const after=(await owner.query('SELECT id,checksum,title,caption,category,position,state,published_at,original FROM rt_gallery_media ORDER BY position')).rows;assert.deepEqual(after,before);
 assert.equal((await gallery.list('grove',staff.marketing.token)).managedCount,2);await deny(change('edit',{id:removed,title:'No restore',caption:'',alt:'Photo',category:'Roads',state:'published'}),404);
});
test('I2-04 legacy over-capacity retains every row/file, caps first ten in existing order, then removal resolves it',async()=>{
 await fill(10,true);const original=(await owner.query('SELECT id FROM rt_gallery_media ORDER BY position LIMIT 1')).rows[0].id;
 // Explicit malformed legacy fixture: bypass API only in disposable database.
 for(let i=11;i<=12;i++)await owner.query("INSERT INTO rt_gallery_media(id,venture_id,original,display,thumbnail,filename,mime,size,width,height,checksum,title,caption,alt,category,position,state,uploader,published_at) SELECT $1,venture_id,original,display,thumbnail,filename,mime,size,width,height,checksum,$2,caption,alt,'Site views',$3,state,uploader,published_at FROM rt_gallery_media WHERE id=$4",[randomUUID(),'Retained legacy '+i,i,original]);
 const before=(await owner.query('SELECT id,checksum,state,position FROM rt_gallery_media ORDER BY position,id')).rows;
 const g=await gallery.list('grove',staff.marketing.token),p=await gallery.list('grove');assert.equal(g.managedCount,12);assert.equal(p.media.length,10);assert.deepEqual(p.media.map(m=>m.id),before.slice(0,10).map(m=>m.id));assert.equal(p.media.filter(m=>m.category==='Site views').length,0);
 await deny(upload(),409);await change('remove',{id:g.media[10].id});await deny(upload(),409);await change('remove',{id:g.media[11].id});await deny(upload(),409);await change('remove',{id:g.media[0].id});await upload();assert.equal((await gallery.list('grove',staff.marketing.token)).managedCount,10);
 assert.deepEqual((await owner.query('SELECT id,checksum,state,position FROM rt_gallery_media WHERE id=ANY($1::uuid[]) ORDER BY position,id',[before.map(m=>m.id)])).rows,before);
});
test('I2-04 genuine database failure rolls back upload/removal and same operation can recover after repair',async()=>{
 const first=await upload();await publish(first.id);const before=await gallery.list('grove',staff.marketing.token),rows=(await owner.query('SELECT id,checksum,gallery_removed_at FROM rt_gallery_media')).rows;
 await owner.query("CREATE FUNCTION reject_gallery_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated persistence failure'; END $$; CREATE TRIGGER gallery_failure BEFORE UPDATE ON rt_gallery_ventures FOR EACH ROW EXECUTE FUNCTION reject_gallery_test()");
 const removal=await body('remove',{id:first.id}),addition=await body('upload',{filename:'rollback.png',base64:bytes.toString('base64')});
 try{await assert.rejects(gallery.change(staff.marketing.token,staff.marketing.csrf,removal),/isolated persistence failure/);await assert.rejects(gallery.change(staff.marketing.token,staff.marketing.csrf,addition),/isolated persistence failure/);}finally{await owner.query('DROP TRIGGER gallery_failure ON rt_gallery_ventures; DROP FUNCTION reject_gallery_test()');}
 assert.deepEqual(await gallery.list('grove',staff.marketing.token),before);assert.deepEqual((await owner.query('SELECT id,checksum,gallery_removed_at FROM rt_gallery_media')).rows,rows);assert.equal((await owner.query('SELECT count(*)::int n FROM rt_operations WHERE id=ANY($1::uuid[])',[[removal.operationId,addition.operationId]])).rows[0].n,0);
 await gallery.change(staff.marketing.token,staff.marketing.csrf,removal);assert.equal((await gallery.list('grove',staff.marketing.token)).managedCount,0);
});
test('I2-04 image decoder rejects malformed, active, oversized and excessive-pixel content; names are not storage paths',async()=>{
 await deny(prepareImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'),'photo.jpg'),415);
 await deny(prepareImage(Buffer.from('not an image'),'photo.png'),400);await deny(prepareImage(Buffer.alloc(8*1024*1024+1),'photo.png'),413);
 const huge=await sharp({create:{width:5000,height:4001,channels:3,background:'#fff'}}).png().toBuffer();await deny(prepareImage(huge,'large.png'),400);
 const r=await change('upload',{filename:'../../not-a-storage-path.png',base64:bytes.toString('base64')});assert.match(r.id,/^[a-f\d-]{36}$/);assert.equal((await gallery.list('grove',staff.marketing.token)).media[0].title,'Untitled photograph');
});
test('I2-04 publication/reorder/replacement stay durable across fresh login and service, with versioned variants',async()=>{
 const ids=await fill(2,true),prior=(await gallery.list('grove')).media[0].url;await change('reorder',{ids:[...ids].reverse()});
 const replacement=await sharp(bytes).webp().toBuffer();await change('replace',{id:ids[0],filename:'replacement.webp',base64:replacement.toString('base64')});
 const token=await service.signIn({login:'marketing',password,entry:'employee'},randomUUID()),fresh=new GalleryService(new DatabaseService(pool,service.secrets));
 const g=await fresh.list('grove',token),p=await fresh.list('grove');assert.equal(g.managedCount,2);assert.deepEqual(p.media.map(m=>m.id),ids.reverse());assert.notEqual(p.media.find(m=>m.id===g.media[1].id)!.url,prior);assert.ok((await fresh.asset(g.media[1].id,'original','')).bytes.equals(replacement));assert.equal(await state(),baseline);
});
test('I2-04 HTTP direct access, public variants and an independent restarted server use canonical gallery records',async()=>{
 const r=await upload();await publish(r.id);const server=application(service,'http://127.0.0.1:5193',false);await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{const address=server.address();assert.ok(address&&typeof address!=='string');const base='http://127.0.0.1:'+address.port;
   assert.equal((await fetch(base+'/api/gallery/grove?manage=1')).status,401);assert.equal((await fetch(base+'/api/gallery-change',{method:'POST',headers:{Origin:'http://evil.example','Content-Type':'application/json'},body:'{}'})).status,403);
   const p=await (await fetch(base+'/api/gallery/grove')).json() as {media:{id:string;thumbnail:string}[]};assert.equal(p.media[0].id,r.id);assert.equal((await fetch(base+p.media[0].thumbnail)).status,200);
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
 assert.equal(await state(),baseline);
});
test('I2-07 same gallery identity supports native text; stale English basis is withheld until reviewed',async()=>{
 const r=await upload();await publish(r.id);
 const source={title:'Approved site photograph',caption:'Preserved caption',alt:'Site photograph for an isolated test',category:'Site views'};
 const translations={te:{source:galleryTranslationSource(source),text:{title:'స్థల చిత్రం',caption:'ప్రస్తుత వివరణ',alt:'పరీక్ష స్థల చిత్రం'}},hi:{source:galleryTranslationSource(source),text:{title:'स्थल की तस्वीर'}}};
 await change('edit',{id:r.id,...source,state:'published',translations});let p=(await gallery.list('grove')).media[0];assert.equal(p.translations?.te?.title,'స్థల చిత్రం');assert.equal(p.id,r.id);assert.doesNotMatch(JSON.stringify(p),/"source"|uploader|operations/);
 await change('edit',{id:r.id,...source,caption:'Changed current English caption',state:'published'});p=(await gallery.list('grove')).media[0];assert.equal(p.translations,undefined);assert.equal(p.caption,'Changed current English caption');
 const managed=(await gallery.list('grove',staff.marketing.token)).media[0];assert.deepEqual(managed.translations,translations);
 await deny(change('edit',{id:r.id,...source,state:'published',translations:{od:{source:'x',text:{title:'wrong'}}}}),400);
 const updated={...source,caption:'Changed current English caption'};translations.te.source=galleryTranslationSource(updated);await change('edit',{id:r.id,...updated,state:'published',translations});assert.equal((await gallery.list('grove')).media[0].translations?.te?.title,'స్థల చిత్రం');assert.equal((await gallery.list('grove')).media[0].translations?.hi,undefined);
 await change('replace',{id:r.id,filename:'replaced.png',base64:bytes.toString('base64')});assert.equal((await gallery.list('grove')).media[0].translations,undefined);
});
