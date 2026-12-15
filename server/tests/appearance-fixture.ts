/** B4-01 isolated PostgreSQL fixture; never used by the application. */
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {DatabaseService} from '../service.ts';
import {protection} from '../security.ts';
import {provisionDemoAccounts} from '../demo-accounts.ts';
import {newState} from '../../src/domain/booking.ts';
export async function appearanceFixture() {
  const name='radiant_access_test_'+randomBytes(8).toString('hex');
  const root=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
  const ownerURL=new URL(process.env.MIGRATION_DATABASE_URL!),runtimeURL=new URL(process.env.DATABASE_URL!);
  assert.equal(ownerURL.pathname,'/postgres');ownerURL.pathname=runtimeURL.pathname='/'+name;
  await root.query('CREATE DATABASE "'+name+'"');
  const owner=new Pool({connectionString:ownerURL.href}),pool=new Pool({connectionString:runtimeURL.href});
  const migrate=()=>execFileSync(process.execPath,['server/migrate.ts'],{env:{...process.env,MIGRATION_DATABASE_URL:ownerURL.href,DATABASE_URL:runtimeURL.href},stdio:'pipe'});
  const password='B4Review!123';
  const service=new DatabaseService(pool,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')));
  const close=async()=>{await pool.end();await owner.end();assert.match(name,/^radiant_access_test_[a-f\d]{16}$/);await root.query('DROP DATABASE "'+name+'"');await root.end();};
  try {
    migrate();await owner.query('INSERT INTO rt_demo_journey(id,state) VALUES(1,$1)',[JSON.stringify(newState('b4-01-isolated'))]);
    await provisionDemoAccounts(owner,password);
    const token=await service.signIn({login:'AdminLP',password,entry:'employee'},'b4-01-fixture'),session=await service.me(token);
    return {name,owner,pool,service,password,token,session,migrate,close};
  } catch(error) {await close();throw error;}
}
