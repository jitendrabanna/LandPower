import { ACCOUNT_ROLES, ROLE_MODULES } from './accountAccess.ts';
import type { AccountRole } from './accountAccess.ts';
import { WORKSPACE_MODULES } from './workspaceModules.ts';
import type { WorkspaceModule } from './workspaceModules.ts';

/** One evaluator for API guards and the editor. Administration is never assignable by exception. */
export const PERMISSIONS = WORKSPACE_MODULES.filter(m=>m.id!=='administration').flatMap(m=>[
  {key:m.id+':view',module:m.id,label:'View'},
  ...(m.id==='management'?[{key:m.id+':export',module:m.id,label:'Export'}]:m.id==='collections'?[]:[{key:m.id+':change',module:m.id,label:'Make changes'}]),
]);
export type PermissionOverrides=Record<string,'allow'|'deny'>;
export function validOverrides(value:unknown):value is PermissionOverrides {
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.entries(value).every(([k,v])=>PERMISSIONS.some(p=>p.key===k)&&(v==='allow'||v==='deny'));
}
export function permissionAllowed(role:AccountRole,overrides:PermissionOverrides={},module:unknown,action='view'):boolean {
  if(!ACCOUNT_ROLES.includes(role)||role==='customer'||!WORKSPACE_MODULES.some(m=>m.id===module))return false;
  if(module==='administration')return role==='admin'&&['view','change'].includes(action);
  if(!PERMISSIONS.some(p=>p.key===module+':'+action)||!validOverrides(overrides))return false;
  if(role==='admin')return true;
  const baseline=(ROLE_MODULES[role] as readonly unknown[]).includes(module);
  const resolve=(a:string)=>overrides[module+':'+a]==='deny'?false:overrides[module+':'+a]==='allow'?true:baseline;
  return resolve('view')&&(action==='view'||resolve(action));
}
export const effectiveModules=(role:AccountRole,overrides:PermissionOverrides={})=>WORKSPACE_MODULES.filter(m=>permissionAllowed(role,overrides,m.id)).map(m=>m.id);
export const effectivePermissions=(role:AccountRole,overrides:PermissionOverrides={})=>PERMISSIONS.filter(p=>permissionAllowed(role,overrides,p.module,p.key.split(':')[1])).map(p=>p.key);
export const accountModule=(modules:readonly WorkspaceModule[],module:unknown)=>modules.includes(module as WorkspaceModule);
