import { WORKSPACE_MODULES } from './workspaceModules.ts';
import type { WorkspaceModule } from './workspaceModules.ts';

/** Fixed server roles. Entry URLs and presentation labels never grant capabilities. */
export const ACCOUNT_ROLES = ['customer','admin','inventory','marketing','sales','finance','documentation','support','management'] as const;
export type AccountRole = typeof ACCOUNT_ROLES[number];
export const ROLE_MODULES:Record<AccountRole,readonly WorkspaceModule[]> = {
  customer:[],admin:WORKSPACE_MODULES.map(m=>m.id),inventory:['workspace'],marketing:['campaigns','website-content'],
  sales:['sales','bank-loans'],finance:['finance','collections','bank-loans'],documentation:['documents','registration'],
  support:['support'],management:['management'],
};
export const ROLE_LABELS:Record<AccountRole,string>={customer:'Customer',admin:'Administration',inventory:'Inventory',marketing:'Marketing',sales:'Sales',finance:'Finance',documentation:'Documentation',support:'Customer Support',management:'Management'};
export const DOMAIN_ROLES={admin:'administration-editor',inventory:'inventory-editor',marketing:'campaign-editor',sales:'sales-editor',finance:'finance-editor',documentation:'documentation-editor',support:'support-editor',management:'management-reader'} as const;
export const canOpenModule=(role:AccountRole,module:unknown)=>typeof module==='string'&&(ROLE_MODULES[role] as readonly string[]|undefined)?.includes(module)===true;
export const workspaceHome=(role:AccountRole,modules:readonly WorkspaceModule[]=ROLE_MODULES[role])=>role==='customer'?'/#explore':'/portal?entry=employee#'+(role==='admin'?'overview':modules[0]??'overview');
