import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceDefault,workspaceOrder,workspaceHome,workspaceModule,workspaceRoute,activeSalesWorkspace} from '../src/domain/accountAccess.ts';
import type {AccountRole} from '../src/domain/accountAccess.ts';
import {effectiveModules,permissionAllowed} from '../src/domain/accountPermissions.ts';
import type {PermissionOverrides} from '../src/domain/accountPermissions.ts';

function account(role:AccountRole,overrides:PermissionOverrides={}){
 return {role,modules:effectiveModules(role,overrides)};
}

test('Employee landing favours primary role and lists all allowed destinations once',()=>{
 for(const changes of [undefined,'deny'] as const){
  const overrides:PermissionOverrides={'sales:view':'allow'};
  if(changes)overrides['sales:change']=changes;
  for(const role of ['management','finance','documentation','support'] as const){
   const s=account(role,overrides);
   const primary=role==='documentation'?'documents':role;
   assert.equal(workspaceDefault(s),primary);
   assert.equal(workspaceHome(role,s.modules),'/portal?entry=employee#'+primary);
   assert.deepEqual(new Set(workspaceOrder(s)),new Set(s.modules));
   assert.equal(workspaceOrder(s).length,s.modules.length);
   assert.ok(activeSalesWorkspace(s,'#sales/ENQ-0123'));
   assert.equal(permissionAllowed(role,overrides,'sales','change'),false);
  }
 }
});
test('Denied view takes precedence and fallback is deterministic',()=>{
 const overrides:PermissionOverrides={'sales:view':'deny','sales:change':'allow'};
 assert.ok(!permissionAllowed('management',overrides,'sales','change'));
 assert.deepEqual(workspaceOrder(account('management',overrides)),['management']);
 assert.equal(workspaceDefault(account('management',{'management:view':'deny','sales:view':'allow'})),'sales');
 assert.equal(workspaceDefault(account('management',{'management:view':'deny'})),'overview');
 assert.equal(workspaceDefault(account('finance',{'finance:view':'deny','sales:view':'allow'})),'collections');
 assert.equal(workspaceDefault(account('admin')),'overview');
 assert.equal(workspaceDefault(account('customer',{'sales:view':'allow'})),null);
 for(const hash of ['#https://elsewhere.invalid','#constructor','#salesforce','#__proto__'])assert.equal(workspaceModule(workspaceRoute(hash)),undefined);
 assert.equal(workspaceModule(workspaceRoute('#quotation/example')),'sales');
});
