import {test} from 'node:test';
import assert from 'node:assert/strict';
import {componentModule,demand,failedModuleUrl} from '../src/services/demand.ts';
import {performanceMessages} from '../src/locales/performance.ts';
import {publicText} from '../src/domain/publicLocale.ts';
test('concurrent explicit and near-view activation share one module, including later reopen',async()=>{
  let calls=0,finish!:(v:{component:string})=>void;
  const load=demand(()=>{calls++;return new Promise<{component:string}>(resolve=>{finish=resolve;});});
  const scroll=load(),click=load();assert.equal(scroll,click);assert.equal(calls,1);
  const module={component:'form'};finish(module);assert.equal(await click,module);
  assert.equal(await load(),module);assert.equal(calls,1);
});
test('failed module activation can retry without reloading the document or replaying an action',async()=>{
  let calls=0;const load=demand(async()=>{if(++calls===1)throw Error('offline');return {ready:true};});
  await assert.rejects(load(),/offline/);assert.deepEqual(await load(),{ready:true});assert.equal(calls,2);
});
test('module retry only accepts same-origin compiled modules, never remote code or business endpoints',()=>{
 const error=(url:string)=>new TypeError('Failed to fetch dynamically imported module: '+url);
 assert.equal(failedModuleUrl(error('http://localhost:5183/assets/Panel-abc.js?lp-retry=1'),'http://localhost:5183'),'http://localhost:5183/assets/Panel-abc.js');
 for(const url of ['https://unknown.example/assets/Panel-abc.js','http://localhost:5183/api/customer','http://user:pass@localhost:5183/assets/a.js','http://localhost:5183/uploads/a.js'])assert.equal(failedModuleUrl(error(url),'http://localhost:5183'),undefined);
});
test('every new loading, failure and motion message has four current translations',()=>{
  for(const row of performanceMessages)for(const [index,locale] of (['en','te','hi','or'] as const).entries()){
    assert.ok(row[index].trim());assert.equal(publicText(locale,row[0]),row[index]);if(index)assert.notEqual(row[index],row[0]);
  }
});
test('a failed dependency cannot masquerade as the requested component on retry',()=>{
 const entry:Record<string,unknown>={Panel:()=>null},dependency:Record<string,unknown>={helper:()=>null};
 assert.equal(componentModule(entry,'Panel'),entry);
 assert.throws(()=>componentModule(dependency,'Panel'),/unavailable/);
 assert.throws(()=>componentModule({Panel:undefined},'Panel'),/unavailable/);
});
