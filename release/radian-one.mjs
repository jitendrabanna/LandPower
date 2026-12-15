// One-time, create-only transfer via the application's authorised endpoints.
// No database connections, credential files, campaign defaults or global reseeding.
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL, URLSearchParams } from 'node:url';
import { createInterface } from 'node:readline/promises';

const target = 'https://appserver1.tail40c713.ts.net:10000';
const name = 'radian one membership';
const venture = 'palm-springs';
const normal = text => String(text || '').trim().toLowerCase().replace(/\s+/g,' ');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const dataKeys = ['kind','ventureId','title','message','membership','presentation','discountBasisPoints','targetPlotIds'];
function fields(row) {
  return Object.fromEntries(dataKeys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]));
}
export function sourceCampaign(source) {
  const matches = source.campaigns.filter(c=>normal(c.title)===name && c.ventureId===venture && c.status==='Active');
  check(matches.length===1,'Local source must have one active Radian One Membership for Palm Springs.');
  const c=matches[0];
  check(c.kind==='membership' && c.membership && !c.legacyOfferId && c.discountBasisPoints===null &&
    Array.isArray(c.targetPlotIds) && !c.targetPlotIds.length && /^[\w-]{1,140}$/.test(c.id), 'Invalid local membership.');
  check(source.records.some(r=>r.id===c.id && r.revision===c.revision && r.eligible && !r.restricted),
    'Local record is unavailable for publication. Check the published Palm Springs page.');
  return c;
}
export function plan(c,uat) {
  const matches=uat.records.filter(r=>r.id===c.id || normal(r.title)===name ||
    r.id==='radian-one-membership' || (r.venture?.id===venture && normal(r.preview?.headline)===name));
  if(matches.length){
    const other=uat.campaigns.find(r=>r.id===c.id);
    check(matches.length===1 && other && matches[0].id===c.id && !matches[0].restricted &&
      other.status==='Active' && isDeepStrictEqual(fields(c),fields(other)),
      'UAT has a different, duplicate, restricted or inactive record. Preserve it and review the conflict.');
    return 'unchanged';
  }
  check(uat.ventures.some(v=>v.id===venture),'Palm Springs is missing from UAT.');
  check(!uat.records.some(r=>r.status==='Active' && r.venture && !r.restricted),
    'Another editable campaign is active. No campaigns will be paused. Review the conflict.');
  return 'create';
}
export function requestFor(c){
  // The server compares this EXACT set under a transaction lock. Any campaign that
  // would be replaced adds a key and causes a 409, including a concurrent change.
  return {operationId:randomUUID(),campaignId:c.id,fields:fields(c),expected:{[c.id]:null}};
}
export function assertPublic(p,id) {
  check(p?.kind==='membership' && p.venture?.id===venture && p.venture.href==='#projects/palm-springs' &&
    (id ? p.id===id : normal(p.headline)===name) && p.membership?.image,
    'The anonymous home endpoint did not select Radian One for Palm Springs.');
}
async function call(ctx,origin,path,write){
  const url=origin+'/api/'+path;
  const opts={maxRedirects:0,timeout:20000,headers:{'Cache-Control':'no-cache'}};
  if(write){
    check(origin===target && path==='campaigns/switch','Only a UAT membership creation is permitted.');
    opts.headers.Origin=target;
    opts.headers['X-CSRF-Token']=write.csrf;
    opts.data=write.body;
  }
  const r=await ctx.request.fetch(url,{...opts,method:write?'POST':'GET'});
  check(r.ok(),path+' failed with HTTP '+r.status()+'. Review access, venture publication and campaign conflicts.');
  return r.json();
}
async function staff(browser,origin,rl){
  const ctx=await browser.newContext();
  const page=await ctx.newPage();
  await page.goto(origin+'/portal?entry=employee#campaigns',{waitUntil:'domcontentloaded'});
  await rl.question('Sign in normally in the new window for '+origin+' and open Campaigns. Press Enter here when ready. ');
  check(new URL(page.url()).origin===origin,'Unexpected site after sign-in.');
  const me=await call(ctx,origin,'session');
  check(me.modules?.includes('campaigns') && (origin!==target || me.role==='admin' || me.permissions?.includes('campaigns:change')),
    'This staff account lacks the required campaign access.');
  return {ctx,me,read:()=>call(ctx,origin,'campaigns/authoring')};
}
export async function verifyGuest(browser,origin,id,revision,saveEvidence){
  const result=await guestAction('dismiss');
  await guestAction('explore');
  await guestAction('visit');
  return result;

  async function guestAction(action){
  const ctx=await browser.newContext({viewport:{width:1366,height:850}});
  try{
    const {promotion:p}=await call(ctx,origin,'campaign-promotion');
    assertPublic(p,id);
    if(action!=='dismiss')check(p.id===result.id&&p.revision===result.revision,'Promotion changed between guest sessions.');
    if(revision!==undefined)check(p.revision===revision,'Public revision differs from the saved campaign.');
    const exact=await call(ctx,origin,'campaign-promotion?id='+encodeURIComponent(p.id));
    check(isDeepStrictEqual(exact.promotion,p),'The selected promotion differs from the campaign endpoint.');
    const page=await ctx.newPage();
    await page.goto(origin+'/#home',{waitUntil:'domcontentloaded'});
    const title=page.locator('.membership-content #cp-title');
    await title.waitFor({state:'visible',timeout:15000});
    check(normal(await title.innerText())===normal(p.headline),'Popup title differs from the public response.');
    const image=page.locator('.membership-venture img');
    await image.waitFor({state:'visible'});
    await page.waitForFunction(()=>globalThis.document.querySelector('.membership-venture img')?.naturalWidth>0,null,{timeout:12000});
    if(saveEvidence)await saveEvidence(page,action);
    if(action==='explore'){
      await page.getByRole('button',{name:'Explore This Venture',exact:true}).click();
      await page.waitForURL(url=>url.hash.split('?')[0]===p.venture.href &&
        new URLSearchParams(url.hash.split('?')[1]).get('campaign')===p.id);
      await page.getByRole('heading',{level:1,name:p.venture.name,exact:true}).waitFor({state:'visible'});
      console.log('PASS: Explore opened the campaign venture.');
      return;
    }
    if(action==='visit'){
      await page.locator('.membership-content .cp-actions button').last().click();
      await page.locator('.sv-footer-note').filter({hasText:'confirm offer eligibility'}).waitFor({state:'visible'});
      await page.getByRole('dialog').getByText(p.venture.name,{exact:true}).first().waitFor({state:'visible'});
      console.log('PASS: Site visit retained the venture and campaign. No submission.');
      return;
    }
    await page.locator('.cp-close').click();
    await page.reload({waitUntil:'load'});
    await page.waitForTimeout(1800);
    check(!await title.isVisible(),'The dismissed popup appeared again in the same session.');
    console.log('PASS: fresh guest saw the membership popup and image. Dismissal persisted on reload.',p.id,p.revision);
    return {id:p.id,revision:p.revision};
  }finally{await ctx.close();}
  }
}
async function main(){
  const [mode,raw,id]=process.argv.slice(2);
  check(['plan','apply','verify'].includes(mode),'Choose plan LOCAL_ORIGIN, apply LOCAL_ORIGIN or verify [CAMPAIGN_ID] [REVISION].');
  const source=mode==='verify'?null:new URL(raw);
  if(source)check(['localhost','127.0.0.1','[::1]'].includes(source.hostname) && ['http:','https:'].includes(source.protocol) &&
    !source.username && !source.password && source.pathname==='/' && !source.search && !source.hash,'Use your local app origin only.');
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright-core');
  const browser=await chromium.launch({channel:process.env.LP_BROWSER||'chrome',headless:mode==='verify'});
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try {
    if(mode==='verify')return await verifyGuest(browser,target,raw,id===undefined?undefined:Number(id));
    check(!id,'Unexpected argument.');
    const local=await staff(browser,source.origin,rl);
    const c=sourceCampaign(await local.read());
    const u=await staff(browser,target,rl);
    const before=await u.read();
    console.log('Staff readback: local source eligible',c.id,c.revision,'UAT records',before.records.length,
      'UAT matching ID',before.records.filter(r=>r.id===c.id).length,'Palm Springs listed',before.ventures.some(v=>v.id===venture));
    const intent=plan(c,before);
    console.log('Local ID:',c.id,'revision:',c.revision,'UAT:',intent,'Target:',target);
    if(mode==='plan')return;
    if(intent==='create'){
      check(await rl.question('After confirming the UAT backup and reviewing the plan, type CREATE to add only this missing record: ')==='CREATE','No changes made.');
      check(isDeepStrictEqual(c,sourceCampaign(await local.read())),'Local campaign changed. Re-run plan.');
      check(plan(c,await u.read())==='create','UAT changed. Re-run plan.');
      const body=requestFor(c);
      console.log('UAT operation ID:',body.operationId);
      const result=await call(u.ctx,target,'campaigns/switch',{csrf:u.me.csrf,body});
      check(result.newlyCreated && result.replaced?.length===0,'Unexpected operation result. Inspect UAT history.');
    }
    const after=await u.read();
    check(plan(c,after)==='unchanged','The campaign was not durably saved.');
    for(const old of before.records)check(after.records.some(r=>r.id===old.id && r.status===old.status && r.revision===old.revision && r.title===old.title && r.restricted===old.restricted),
      'An existing campaign changed. Inspect the audit history.');
    const row=after.records.find(r=>r.id===c.id);
    check(row.eligible&&row.selected,'Saved membership is not the selected homepage promotion.');
    const result=await verifyGuest(browser,target,c.id,row.revision);
    console.log('VERIFIED',result.id,result.revision);
  }finally{rl.close();await browser.close();}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  main().catch(e=>{console.error('Release check failed.',e.message);process.exitCode=1;});
}
