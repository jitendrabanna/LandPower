import test from 'node:test';
import assert from 'node:assert/strict';
import {activeSalesWorkspace, isExploreRoute, salesLanding, workspaceHome, workspaceRoute} from '../src/domain/accountAccess.ts';
import type {AccountRole} from '../src/domain/accountAccess.ts';
import {effectiveModules} from '../src/domain/accountPermissions.ts';
import type {PermissionOverrides} from '../src/domain/accountPermissions.ts';

const account=(role:AccountRole,overrides:PermissionOverrides={})=>({role,modules:effectiveModules(role,overrides)});
const sales=account('sales');

test('Sales defaults use ordered effective access, never account names',()=>{
  for(const user of [sales,account('sales',{'bank-loans:view':'deny'})]){
    assert.equal(workspaceHome(user.role,user.modules),'/portal?entry=employee#sales');
    assert.ok(salesLanding(user,''));
    for(const hash of ['#explore','#explore/available','#explore?venture=grove&view=list']){
      assert.ok(isExploreRoute(hash));
      assert.ok(salesLanding(user,hash));
    }
  }
});

test('Sales details and related workflows use the active workspace without a default redirect',()=>{
  for(const hash of ['#sales','#sales/ENQ-0021','#sales/ENQ-0021/bank','#quotation/example','#sales?status=New']){
    assert.equal(salesLanding(sales,hash),false);
    assert.ok(activeSalesWorkspace(sales,hash));
    assert.equal(workspaceRoute(hash),hash.startsWith('#quotation')?'quotation':'sales');
  }
  for(const hash of ['#home','#projects','#projects/palm-springs?section=plots','#bank-loans','#salesforce','#explore-more','#server-records']){
    assert.equal(salesLanding(sales,hash),false);
    assert.equal(activeSalesWorkspace(sales,hash),false);
  }
});

test('Admin and other multi-module employees keep their primary entry and can switch to Sales',()=>{
  for(const [user,home] of [[account('admin'),'overview'],[account('finance',{'sales:view':'allow'}),'finance'],[account('inventory',{'sales:view':'allow'}),'workspace']] as const){
    assert.equal(workspaceHome(user.role,user.modules),'/portal?entry=employee#'+home);
    assert.equal(salesLanding(user,''),false);
    assert.equal(salesLanding(user,'#explore'),false);
    assert.ok(activeSalesWorkspace(user,'#sales/ENQ-0001'));
    assert.equal(activeSalesWorkspace(user,'#'+home),false);
  }
});

test('Guests, customers, unrelated roles and revoked Sales users do not gain Sales navigation',()=>{
  for(const user of [null,account('customer'),account('management'),account('sales',{'sales:view':'deny'})]){
    assert.equal(activeSalesWorkspace(user,'#sales/ENQ-0001'),false);
    assert.equal(salesLanding(user,'#explore'),false);
    assert.equal(salesLanding(user,''),false);
  }
  assert.equal(workspaceHome('customer'),'/#explore');
  assert.equal(workspaceHome('management'),'/portal?entry=employee#management');
});
