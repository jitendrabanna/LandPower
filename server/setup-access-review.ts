/** Explicit isolated local provisioning. Never called by application startup. */
import { existsSync,readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Pool } from 'pg';
import { provisionDemoAccounts } from './demo-accounts.ts';

const control=new URL(process.env.MIGRATION_DATABASE_URL!),runtime=new URL(process.env.DATABASE_URL!);
if(!['127.0.0.1','localhost'].includes(control.hostname)||control.pathname!=='/postgres'||!['127.0.0.1','localhost'].includes(runtime.hostname))throw Error('Use the isolated test configuration with postgres as its control database.');
let settings:Record<string,string>;
if(existsSync('.env.access-review'))settings=Object.fromEntries(readFileSync('.env.access-review','utf8').split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
else{
  const name='radiant_access_review_'+randomBytes(8).toString('hex'),root=new Pool({connectionString:control.toString()});
  try{await root.query(`CREATE DATABASE "${name}"`);}finally{await root.end();}
  control.pathname=runtime.pathname='/'+name;
  settings={MIGRATION_DATABASE_URL:control.toString(),DATABASE_URL:runtime.toString(),APP_ORIGIN:'http://127.0.0.1:5184',PORT:'5184',IDENTITY_ENCRYPTION_KEY:randomBytes(32).toString('hex'),IDENTITY_LOOKUP_KEY:randomBytes(32).toString('hex'),DEMO_INITIAL_PASSWORD:process.env.DEMO_INITIAL_PASSWORD!};
  writeFileSync('.env.access-review',Object.entries(settings).map(([k,v])=>k+'='+v).join('\n')+'\n');
}
const ownerUrl=new URL(settings.MIGRATION_DATABASE_URL);
if(!['localhost','127.0.0.1'].includes(ownerUrl.hostname)||!/^\/radiant_access_review_[a-f\d]{16}$/.test(ownerUrl.pathname))throw Error('Invalid review database.');
execFileSync(process.execPath,['server/migrate.ts'],{env:{...process.env,...settings},stdio:'pipe'});
const pool=new Pool({connectionString:ownerUrl.toString()});
try{const result=await provisionDemoAccounts(pool,settings.DEMO_INITIAL_PASSWORD);mkdirSync('verification/access',{recursive:true});writeFileSync('verification/access/provisioning.json',JSON.stringify({isolated:true,database:ownerUrl.pathname.slice(1),...result},null,2));console.log('Isolated review ready at http://127.0.0.1:5184 (start with npm run access:review). Ten-account mapping saved without credentials.');}finally{await pool.end();}
