import { config } from './config.ts';
import { DatabaseService } from './service.ts';
import { application } from './http.ts';
const c=config();
await c.pool.query('SELECT 1 FROM rt_accounts LIMIT 1');
const server=application(new DatabaseService(c.pool,c.secrets),c.origin,c.production,'dist');
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(c.port,'127.0.0.1',()=>process.stdout.write(`Radiant Terra server listening on http://127.0.0.1:${c.port}\n`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{void c.pool.end().then(()=>process.exit(0));}));
