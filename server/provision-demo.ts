import { Pool } from 'pg';
import { provisionDemoAccounts } from './demo-accounts.ts';
const pool=new Pool({connectionString:process.env.MIGRATION_DATABASE_URL});
try{const result=await provisionDemoAccounts(pool,process.env.DEMO_INITIAL_PASSWORD??'');console.log(JSON.stringify(result,null,2));}finally{await pool.end();}
