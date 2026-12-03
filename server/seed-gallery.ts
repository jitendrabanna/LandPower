import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { seedCatalog } from '../src/data/seedCatalog.ts';
import { passwordHash } from './security.ts';
import { prepareImage, insertMedia } from './gallery.ts';

const origin=new URL(process.env.APP_ORIGIN||'http://127.0.0.1:5183');
const connection=process.env.MIGRATION_DATABASE_URL;
if(process.env.NODE_ENV==='production'||!['localhost','127.0.0.1'].includes(origin.hostname)||!connection||!['localhost','127.0.0.1'].includes(new URL(connection).hostname))throw new Error('This initializer is restricted to a local development database.');
const root=resolve(process.argv[2]||'../Land_Power_Phase2_reference/land-power-phase2-reference');
const input=JSON.parse(await readFile(resolve(root,'seeds/river-oaks-gallery.seed.json'),'utf8'));
const matches=seedCatalog().ventures.filter(v=>v.name===input.venture.displayName&&v.id==='grove');
if(matches.length!==1||input.stableSeedNamespace!=='land-power-phase2-river-oaks-v1'||input.media.length!==10)throw new Error('Seed input or existing River Oaks identity is ambiguous.');
const pool=new Pool({connectionString:connection}),db=await pool.connect();
let generated='';
try{
  await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(735104317)');
  let employee=(await db.query('SELECT id,role FROM rt_accounts WHERE login=$1',[input.demoEmployee.suggestedEmail])).rows[0];
  if(employee&&employee.role!=='marketing')throw new Error('The demo login is already used by a different role.');
  const created=!employee;
  if(!employee){generated=randomBytes(24).toString('base64url');employee={id:randomUUID(),role:'marketing'};await db.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[employee.id,input.demoEmployee.suggestedEmail,await passwordHash(generated),'marketing',input.demoEmployee.displayName]);}
  await db.query("INSERT INTO rt_gallery_ventures(venture_id) VALUES('grove'),('meadows') ON CONFLICT DO NOTHING");
  // Routine reruns never reinstate revoked assignments or reset passwords.
  if(created)await db.query("INSERT INTO rt_gallery_assignments(account_id,venture_id) VALUES($1,'grove')",[employee.id]);
  const prior=Number((await db.query('SELECT count(*) FROM rt_gallery_media WHERE seed_key LIKE $1',[input.stableSeedNamespace+':%'])).rows[0].count);
  let imported=0;
  for(const item of input.media){
    const key=input.stableSeedNamespace+':'+item.seedKey;
    if((await db.query('SELECT 1 FROM rt_gallery_media WHERE seed_key=$1',[key])).rows.length)continue;
    const path=resolve(root,item.file);if(!path.startsWith(root+sep))throw new Error('Seed file escapes the package.');
    const bytes=await readFile(path);if(createHash('sha256').update(bytes).digest('hex')!==item.fileSha256)throw new Error('Seed checksum does not match: '+item.file);
    const file=await prepareImage(bytes,item.originalFilename);
    const id=await insertMedia(db,'grove',employee.id,file,{title:item.title,caption:item.caption,alt:item.altText,category:item.category,position:item.displayOrder,state:'published',seedKey:key});
    if(prior===0&&(item.isCover||item.isHero))await db.query('UPDATE rt_gallery_media SET cover=$2,hero=$3 WHERE id=$1',[id,item.isCover,item.isHero]);imported++;
  }
  if(imported)await db.query("UPDATE rt_gallery_ventures SET revision=revision+1 WHERE venture_id='grove'");
  // Credential output is local/private and generated, never bundled or hardcoded.
  if(generated){await mkdir('server-data',{recursive:true});await writeFile('server-data/local-marketing-login.txt',`Local demo only\nURL: ${origin.origin}/portal?entry=employee\nLogin: ${input.demoEmployee.suggestedEmail}\nPassword: ${generated}\n`,{flag:'wx'});}
  await db.query('COMMIT');
  const counts=(await db.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE state='published')::int AS published,count(*) FILTER(WHERE cover)::int AS covers,count(*) FILTER(WHERE hero)::int AS heroes FROM rt_gallery_media WHERE venture_id='grove'")).rows[0];
  process.stdout.write(JSON.stringify({employee:created?'created':'reused',imported,...counts,credentials:generated?'server-data/local-marketing-login.txt':'Existing credentials retained'},null,2)+'\n');
}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();await pool.end();}
