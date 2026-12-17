import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {gridFixture} from './sales-grid-fixture.ts';
import {palmFixture} from './palm-fixture.ts';

test('Sales grid filters the full staff scope, counts distinct enquiries and pages in stable order',async()=>{
 const f=await gridFixture();
 try{
  const {expected,first,second,sessions,csrf,sales}=f;
  assert.equal(first.name,second.name);assert.notEqual(first.id,second.id);
  const queue=(q:Record<string,unknown>={},role='sales')=>sales.queue(sessions[role],q,csrf[role]);
  const before=await f.state();
  const ids=async(q:Record<string,unknown>,role='sales')=>{
   const all:string[]=[];
   for(let page=1;;page++){
    const result=await queue({...q,page},role);
    assert.equal(result.page,page);
    all.push(...result.items.map(e=>e.summary.reference));
    if(page*result.size>=result.total){assert.equal(all.length,result.total);return all;}
   }
  };
  assert.equal((await queue()).size,10);
  for(const size of [10,25,50,100])assert.deepEqual(await ids({size}),expected.map(e=>e.id));
  for(const [role,user] of [['sales',first],['second',second]] as const){
   const mine=expected.filter(e=>e.mine===user.id);
   assert.deepEqual(await ids({mine:true},role),mine.map(e=>e.id));
   const target=mine.filter(e=>e.type==='booking-request'&&e.venture==='palm-springs'&&e.progress==='In progress');
   const q={type:'booking-request',progress:'In progress',venture:'palm-springs',mine:true};
   assert.deepEqual(await ids(q,role),target.map(e=>e.id));
   const result=await queue(q,role);
   assert.deepEqual(result.counts,{open:target.length,due:target.filter(e=>e.due).length,closed:0});
   assert.equal((await queue({...q,q:'nothing matches'},role)).total,0);
  }
  for(const type of ['site-visit','booking-request','general']){
   assert.deepEqual(await ids({type}),expected.filter(e=>e.type===type).map(e=>e.id));
  }
  for(const progress of ['New','In progress','Closed','Converted']){
   assert.deepEqual(await ids({progress}),expected.filter(e=>e.progress===progress).map(e=>e.id));
  }
  const last=await queue({page:999});
  assert.equal(last.page,13);assert.equal(last.items.length,3);
  assert.equal(last.items.at(-1)?.type,'booking-request'); // Operation and receipt survived.
  assert.equal(last.items.at(-2)?.type,null); // No originating evidence.
  for(const q of ['enq-0010','MeRiDiaN','VISITOR10@EXAMPLE.TEST','+91 (00000) 00010']){
   assert.deepEqual(await ids({q}),['ENQ-0010']);
  }
  assert.equal((await queue({q:'West Visitor'})).total,11);
  assert.equal((await queue({q:'North Visitor'})).total,10);
  assert.equal((await queue({q:'West Visitor',page:2})).items.length,1);
  for(const quick of ['open','closed','due']){
   assert.deepEqual(await ids({quick}),expected.filter(e=>quick==='due'?e.due:quick==='closed'?e.progress==='Closed':e.progress!=='Closed').map(e=>e.id));
  }
  for(const q of [{mine:1},{ownerId:second.id},{page:0},{page:1.1},{size:20},{type:'Plot Book'},{quick:'other'},{progress:'bad'},{venture:'absent'},{q:[]},{before:30}]){
   await assert.rejects(queue(q),{status:400});
  }
  for(const role of ['customer','management','finance'])await assert.rejects(queue({},role),{status:403});
  await assert.rejects(sales.queue(sessions.sales,{mine:true},csrf.second),{status:403});
  assert.deepEqual((await f.state()).sales,before.sales);
  const isolated=await palmFixture();
  try{
   await isolated.visits.submitGeneral({operationId:randomUUID(),identity:'guest',name:'Separate Scope',mobile:'+910000000038',email:'',ventureId:'grove',remarks:'Other scope',sourceRoute:'/#home'},'',randomUUID());
   for(const role of ['sales','second']){
    await assert.rejects(isolated.sales.queue(sessions[role],{}),{status:401});
    const none=await queue({q:'Separate Scope'},role);
    assert.equal(none.total,0);assert.deepEqual(none.counts,{open:0,due:0,closed:0});
   }
  }finally{await isolated.close();}
 }finally{await f.close();}
});
