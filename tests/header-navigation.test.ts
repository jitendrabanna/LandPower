import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_ROLES, ROLE_MODULES, activeSalesWorkspace } from '../src/domain/accountAccess.ts';
import { headerNavigation } from '../src/portal/headerNavigation.ts';

test('only employee entry and employee workspaces replace Explore Plots', () => {
  assert.deepEqual(headerNavigation(null, 'login', false), {showWebsite:true, tabs:[]});
  assert.equal(headerNavigation(null, undefined, false).showWebsite, false);
  for (const role of ACCOUNT_ROLES) {
    const session={role, modules:ROLE_MODULES[role]};
    const view=role==='admin'||role==='customer'?undefined:role==='sales'||role==='inventory'?role:'workspace';
    const {showWebsite,tabs}=headerNavigation(session, view, false);
    assert.equal(showWebsite, role!=='customer', role);
    assert.deepEqual(tabs.map(tab=>tab.id), role==='admin'?[]:session.modules, role);
    assert.deepEqual(tabs.filter(tab=>tab.disabled).map(tab=>tab.id), role==='sales'?['bank-loans']:[], role);
    assert.deepEqual(headerNavigation(session, undefined, true), {showWebsite:false,tabs:[]});
  }
});

test('the active workspace controls the bank tab for employees with multiple roles', () => {
  const session={role:'finance', modules:['sales','bank-loans','finance','collections']} as const;
  for(const route of ['#finance','#sales','#sales/detail','#quotation/7','#bank-loans','#collections','#finance']){
    const view=activeSalesWorkspace(session,route)?'sales':'workspace';
    const {tabs}=headerNavigation(session,view,false);
    assert.deepEqual(tabs.map(tab=>tab.id),['finance','collections','bank-loans','sales']);
    assert.equal(tabs[2].disabled, ['#sales','#sales/detail','#quotation/7'].includes(route), route);
    assert.ok(tabs.every(tab=>tab.id==='bank-loans'||!tab.disabled));
  }
});

test('the disabled presentation never grants an extra tab', () => {
  const restricted={role:'sales',modules:['sales']} as const;
  const reader={role:'management',modules:['sales','management']} as const;
  assert.deepEqual(headerNavigation(restricted,'sales',false).tabs,[{id:'sales',disabled:false}]);
  assert.deepEqual(headerNavigation(reader,'sales',false).tabs,[
    {id:'management',disabled:false},{id:'sales',disabled:false},
  ]);
});
