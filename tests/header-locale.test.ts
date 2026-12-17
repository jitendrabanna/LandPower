import test from 'node:test';
import assert from 'node:assert/strict';
import { activePublicSection, createHeaderLocalePreference, HEADER_LABELS, HEADER_LANGUAGES, HEADER_LOCALE_KEY, PUBLIC_NAVIGATION } from '../src/domain/headerLocale.ts';

test('I2-01 all four locales translate navigation and account actions with the same trusted routes', () => {
  for (const {code} of HEADER_LANGUAGES) {
    const labels = HEADER_LABELS[code];
    for (const section of PUBLIC_NAVIGATION) assert.ok(labels.nav[section].trim());
    for (const key of ['language','menu','close','navigation','customerLogin','employeeLogin','bookVisit','myAccount','myWorkspace','signOut','accountMenu'] as const) {
      assert.ok(labels[key].trim());
      if (code !== 'en') assert.notEqual(labels[key], HEADER_LABELS.en[key]);
    }
    assert.match(labels.brandHome, /Land Power/);
    assert.equal(Object.keys(labels.roles).length, 9);
  }
});

test('I2-01 preference survives a fresh reader, notifies subscribers and changes only its dedicated key', () => {
  const values = new Map([['session','unchanged'],['customer-context','plot-12']]);
  const storage = { getItem:(key:string)=>values.get(key)??null, setItem:(key:string,value:string)=>{values.set(key,value);} };
  const preference = createHeaderLocalePreference(()=>storage);
  let updates=0; const unsubscribe=preference.subscribe(()=>updates++);
  assert.equal(preference.get(),'en');
  for (const {code} of HEADER_LANGUAGES) { preference.set(code); assert.equal(createHeaderLocalePreference(()=>storage).get(),code); }
  assert.equal(updates,3); assert.equal(values.get('session'),'unchanged'); assert.equal(values.get('customer-context'),'plot-12');
  assert.deepEqual([...values.keys()].sort(),['session','customer-context',HEADER_LOCALE_KEY].sort());
  unsubscribe(); preference.set('en'); assert.equal(updates,3);
});

test('I2-01 invalid/missing preferences and blocked storage remain usable without route or auth effects', () => {
  for (const saved of [null,'','fr','TE','<script>',JSON.stringify({code:'te'})]) {
    const preference=createHeaderLocalePreference(()=>({getItem:()=>saved,setItem:()=>{throw Error('blocked');}}));
    assert.equal(preference.get(),'en'); preference.set('hi'); assert.equal(preference.get(),'hi');
    preference.set('unknown'); assert.equal(preference.get(),'hi');
  }
  const unavailable=createHeaderLocalePreference(()=>{throw Error('Storage disabled');});
  assert.equal(unavailable.get(),'en'); unavailable.set('or'); assert.equal(unavailable.get(),'or');
});

test('I2-01 external preference changes and clear update the current header without writing other state', () => {
  let writes=0; const preference=createHeaderLocalePreference(()=>({getItem:()=>null,setItem:()=>{writes++;}}));
  preference.fromStorage('te'); assert.equal(preference.get(),'te');
  preference.fromStorage(null); assert.equal(preference.get(),'en'); assert.equal(writes,0);
});

test('I2-01 active public section follows actual hash routes and leaves parameters untouched', () => {
  const routes:Record<string,string|undefined>={ '':'home','#home':'home','#projects?status=ongoing':'projects','#projects/river-oaks-phase-ii?plot=grove-12&section=plots':'projects','#services/luxury-villas':'projects','#developments/ongoing':'projects','#company/leadership':'about','#about':'about','#reviews':'home','#testimonials':undefined,'#gallery':'gallery','#contact':'contact','#privacy-policy':undefined };
  for (const [hash,section] of Object.entries(routes)) assert.equal(activePublicSection(hash),section);
});
