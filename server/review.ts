// Explicit, isolated browser fixture. Never writes the runtime application database.
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { passwordHash, protection } from './security.ts';
import { DatabaseService } from './service.ts';
import { application } from './http.ts';
const owner=process.env.MIGRATION_DATABASE_URL;if(!owner)throw new Error('Local database configuration is required.');
const name='radiant_review_'+randomBytes(8).toString('hex'),url=new URL(owner);url.pathname='/'+name;
const management=new Pool({connectionString:owner});await management.query(`CREATE DATABASE "${name}"`);
const pool=new Pool({connectionString:url.toString()});await pool.query(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
await pool.query('INSERT INTO rt_accounts(id,login,password_hash,role,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),'review-admin',await passwordHash('Review-only passphrase 2026!'),'admin','Fictional Review Administrator']);
const service=new DatabaseService(pool,protection(randomBytes(32).toString('hex'),randomBytes(32).toString('hex')));
const server=application(service,'http://localhost:5383',false,'dist');
server.listen(5383,'127.0.0.1',()=>process.stdout.write('Isolated fictional review: http://localhost:5383/portal\nUse the review-only credentials documented in server/review.ts.\n'));
const close=()=>server.close(()=>void(async()=>{await pool.end();if(!/^radiant_review_[a-f\d]{16}$/.test(name))throw new Error('Unexpected review database.');await management.query(`DROP DATABASE "${name}"`);await management.end();process.exit(0);})());
process.once('SIGINT',close);process.once('SIGTERM',close);
