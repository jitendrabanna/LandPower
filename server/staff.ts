import { createInterface } from 'node:readline/promises';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { passwordHash, text } from './security.ts';
const cli=createInterface({input:process.stdin,output:process.stdout});
const login=text(await cli.question('Staff login (email or a unique username): '),'Login',254).toLowerCase();
const name=text(await cli.question('Display name: '),'Name',100);
const role=await cli.question('Role (admin or sales): ');
if(!['admin','sales'].includes(role))throw new Error('Role must be admin or sales.');
cli.close();
if(!process.stdin.isTTY)throw new Error('Run this command in an interactive terminal.');
process.stdout.write('New password (15–128 characters; hidden): ');
const secret=await new Promise<string>((resolve,reject)=>{
  let value='';process.stdin.setRawMode(true);process.stdin.resume();
  const done=()=>{process.stdin.off('data',read);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');};
  const read=(chunk:Buffer)=>{for(const c of chunk.toString('utf8')){if(c==='\u0003'){done();reject(new Error('Cancelled.'));return;}if(c==='\r'||c==='\n'){done();resolve(value);return;}if(c==='\u007f'||c==='\b')value=value.slice(0,-1);else if(c>=' ')value+=c;}};
  process.stdin.on('data',read);
});
const encrypted=await passwordHash(secret),pool=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
try{
  await pool.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),login,encrypted,role,name]);
  process.stdout.write('Staff account created. Sign in at /portal. No demo profile or business record was changed.\n');
}finally{await pool.end();}
