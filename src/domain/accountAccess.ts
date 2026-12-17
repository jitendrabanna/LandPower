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

// An exception grants enquiry visibility without making the reader a Sales operator.
export const salesStaff=(role:AccountRole)=>role==='admin'||role==='sales';

// The catalogue order is stable but does not indicate the employee's primary job.
type WorkspaceAccess = {role:AccountRole; modules:readonly WorkspaceModule[]};
export function workspaceOrder({role,modules}:WorkspaceAccess){
  return [...new Set([...ROLE_MODULES[role],...WORKSPACE_MODULES.map(m=>m.id)])].filter(id=>modules.includes(id));
}
export const workspaceDefault=(s:WorkspaceAccess)=>s.role==='admin'?'overview':s.role==='customer'?null:workspaceOrder(s)[0]??'overview';
export const workspaceHome=(role:AccountRole,modules:readonly WorkspaceModule[]=ROLE_MODULES[role])=>
  role==='customer'?'/#explore':'/portal?entry=employee#'+workspaceDefault({role,modules});

export const isExploreRoute=(hash:string)=>/^#explore(?:\/available)?(?:\?|$)/.test(hash);

// A shared Explore bookmark carries no staff identity. Never infer Sales from module access alone.
export function salesLanding(session:WorkspaceAccess|null,hash:string){
  return !!session&&workspaceDefault(session)==='sales'&&(!hash||isExploreRoute(hash));
}

export function workspaceRoute(hash:string){
  const path=hash.slice(1).split('/')[0];
  return /^(sales|quotation)\?/.test(path)?path.split('?')[0]:path||'overview';
}

export function activeSalesWorkspace(session:WorkspaceAccess|null,hash:string){
  const route=workspaceRoute(hash);
  return !!session&&session.role!=='customer'&&session.modules.includes('sales')&&(route==='sales'||route==='quotation');
}

export function workspaceModule(route:string):WorkspaceModule|undefined{
  const aliases:Partial<Record<string,WorkspaceModule>>={
    quotation:'sales','document-summary':'documents','handover-summary':'registration',
    'instalment-receipt':'collections',receipt:'collections',
  };
  return WORKSPACE_MODULES.find(m=>m.id===route)?.id??(Object.hasOwn(aliases,route)?aliases[route]:undefined);
}
