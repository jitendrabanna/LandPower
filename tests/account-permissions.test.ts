import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_ROLES,canOpenModule } from '../src/domain/accountAccess.ts';
import { WORKSPACE_MODULES } from '../src/domain/workspaceModules.ts';
import { effectiveModules,permissionAllowed,validOverrides } from '../src/domain/accountPermissions.ts';
test('05B effective access preserves all 5A role baselines and denies unsupported actions',()=>{
  for(const r of ACCOUNT_ROLES)for(const m of WORKSPACE_MODULES){assert.equal(permissionAllowed(r,{},m.id),canOpenModule(r,m.id));assert.equal(permissionAllowed(r,{},m.id,'execute'),false);}
});
test('05B explicit exceptions require module View and cannot substitute for Administration role',()=>{
  assert.equal(permissionAllowed('sales',{'management:export':'allow'},'management','export'),false);
  assert.equal(permissionAllowed('sales',{'management:view':'allow','management:export':'allow'},'management','export'),true);
  assert.equal(permissionAllowed('sales',{'sales:view':'deny','sales:change':'allow'},'sales','change'),false);
  assert.equal(permissionAllowed('customer',{'sales:view':'allow'},'sales'),false);
  assert.equal(validOverrides({'administration:view':'allow'}),false);
  assert.equal(validOverrides({'sales:approve':'allow'}),false);
  assert.equal(permissionAllowed('management',{},'administration'),false);
  assert.equal(effectiveModules('admin').length,12);
});
