import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
if(existsSync('.env.server')||existsSync('.env.database'))throw new Error('Configuration already exists. It was not overwritten.');
const owner=randomBytes(32).toString('hex'),app=randomBytes(32).toString('hex');
writeFileSync('.env.database',`POSTGRES_USER=radiant_owner\nPOSTGRES_PASSWORD=${owner}\nPOSTGRES_DB=radiant_terra\n`,{mode:0o600,flag:'wx'});
writeFileSync('.env.server',`DATABASE_URL=postgresql://radiant_app:${app}@127.0.0.1:5483/radiant_terra\nMIGRATION_DATABASE_URL=postgresql://radiant_owner:${owner}@127.0.0.1:5483/radiant_terra\nIDENTITY_ENCRYPTION_KEY=${randomBytes(32).toString('hex')}\nIDENTITY_LOOKUP_KEY=${randomBytes(32).toString('hex')}\nAPP_ORIGIN=http://127.0.0.1:5183\nPORT=5283\n`,{mode:0o600,flag:'wx'});
if(process.platform==='win32'){
  const principal=`${process.env.USERDOMAIN}\\${process.env.USERNAME}:(F)`;
  for(const file of ['.env.database','.env.server'])execFileSync('icacls',[file,'/inheritance:r','/grant:r',principal],{stdio:'ignore'});
}
process.stdout.write('Created local database configuration with independent random secrets. Keep both .env files private and back up identity keys separately.\n');
