import {randomUUID} from 'node:crypto';
import {palmFixture} from './palm-fixture.ts';
import {businessDate} from '../../src/domain/salesTime.ts';
import type {Enquiry} from '../../src/domain/salesTypes.ts';
import type {SalesType} from '../../src/domain/salesWorkspace.ts';

export async function gridFixture(){
 const f=await palmFixture();
 try{
  const {sessions,csrf,service,owner}=f;
  await owner.query(`INSERT INTO rt_accounts(id,login,password_hash,role,name)
   SELECT $1,'grid-second',password_hash,role,name FROM rt_accounts WHERE login='ps02-sales'`,[randomUUID()]);
  sessions.second=await service.signIn({login:'grid-second',password:f.password},'grid-second');
  const first=await service.me(sessions.sales),second=await service.me(sessions.second);
  csrf.second=second.csrf;
  const palm=f.plot.ventureId;
  const common={requestVersion:2,identity:'guest',name:'Example Visitor',mobile:'+910000000010',callingCode:'+91',
   email:'',ventureId:palm,remarks:'Local test',sourceRoute:'/#projects/palm-springs',language:'en'};
  const registered=await f.booking.submit(sessions.customer,csrf.customer,{operationId:randomUUID(),ventureId:'grove',plotId:'RO-053',
   contextToken:(await f.booking.context(sessions.customer,'grove','RO-053')).contextToken,funding:'own',language:'en',sourceRoute:'/#projects/river-oaks-phase-ii'},randomUUID());
  const visit=await f.visits.submit({...common,operationId:randomUUID(),plotId:f.plot.id,preferredDate:businessDate(new Date(Date.now()+86400000*3).toISOString()),
   preferredTime:'Morning',visitMode:'pickup',pickup:{address:'Local meeting location',mapsUrl:'',position:null}},'','grid-visit');
  const general=await f.visits.submitGeneral({...common,operationId:randomUUID()},'','grid-general');
  const state=await f.state(),sales=state.sales;
  const seed=(ref:string)=>sales.enquiries.find(e=>e.reference===ref)!;
  const templates=[seed(registered.reference),seed(visit.reference),seed(general.reference)];
  const types:SalesType[]=['booking-request','site-visit','general'];
  const expected:{id:string;type:SalesType|null;mine:string|null;progress:string;venture:string;due:boolean}[]=[];
  const now=Date.now();
  // Keep the original operation and receipt for one pre-metadata request.
  sales.enquiries=[];
  for(let i=1;i<=123;i++){
   const kind=i===1?0:(123-i)%3,e:Enquiry=structuredClone(templates[kind]),id='ENQ-'+String(i).padStart(4,'0');
   const at=new Date(now-Math.floor((123-i)/2)*86400000).toISOString();
   e.id=e.reference=id;e.createdAt=at;
   if(i!==1)e.messages[0].id=randomUUID();
   const name=i===12?'Long Example Visitor With An Extended Family Name':i===10?'Meridian Guest':
    i<=11?'North Visitor':i<=23?'West Visitor':['Mira Sample','Anil Example','Dia Visitor','Kiran Sample','Ravi Example','Asha Visitor','Neha Sample'][i%7];
   e.contact={...e.contact,name,mobile:'+910000000'+String(i).padStart(3,'0'),email:'visitor'+i+'@example.test'};
   const isPalm=i>2&&i%5!==0;
   e.ventureId=isPalm?palm:'grove';e.context.venture=isPalm?'Palm Springs':'River Oaks Phase-II';
   if(kind!==2){e.plotId=isPalm?f.plot.id:'RO-053';e.context.plot=isPalm?f.plot.number??null:'53';}
   let type:SalesType|null=types[kind];
   if(i===1||i===2){
    delete e.bookingRequest;delete e.publicEnquiry;delete e.siteVisitRequest;
    e.source.channel='Customer website';e.customerId=templates[0].customerId;e.plotId='RO-053';e.context.plot='53';
    if(i===2)type=null;
   }else if(e.bookingRequest){
    e.bookingRequest.operationId=e.messages[0].id;
    e.bookingRequest.notification.id='booking-request:'+e.bookingRequest.operationId;
    if(i%2){e.customerId=null;Object.assign(e.bookingRequest,{identity:'guest',accountId:null,customerId:null});}
   }
   e.progress=i%7===0?'Closed':i%4===0||i===122?'New':'In progress';
   const due=e.progress==='In progress'&&i%3===0&&i%2===1;
   e.followUpDate=due?'2025-01-12':'';e.nextAction=e.progress==='Closed'?'':'Follow up';
   const agent=i%4===3?first:i%4===1?second:null;
   if(agent){
    const who={id:agent.id,name:agent.name};
    e.salesAssignments=[{id:randomUUID(),kind:'assign-self',at,actor:who,owner:who,previous:null,enquiryId:id}];
   }
   sales.enquiries.push(e);
   expected.unshift({id,type,mine:agent?.id??null,progress:e.progress,venture:e.ventureId,due});
  }
  sales.sequence=sales.enquiries.length;
  await f.replace(state);
  return {...f,expected,first,second};
 }catch(error){await f.close();throw error;}
}
