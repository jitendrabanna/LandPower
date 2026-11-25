import type { DemoState, DemoMode } from './types.ts';

/** The single fixed role map supplies both guards and the read-only matrix. */
export const STAFF_ROLES = Object.freeze([
  { id:'inventory-editor', label:'Inventory', mode:'staff', landing:'workspace', capabilities:['inventory'], owns:'Existing venture/plot master fields and permitted pricing/status; allocation restrictions still apply.' },
  { id:'campaign-editor', label:'Marketing', mode:'marketing', landing:'campaigns', capabilities:['campaigns','website'], owns:'Campaigns and supplementary website content.' },
  { id:'sales-editor', label:'Sales', mode:'sales', landing:'sales', capabilities:['sales','plan-selection','bank-preparation'], owns:'Enquiries, visits, quotations, eligible-plan selection and limited enquiry referral preparation/status.' },
  { id:'finance-editor', label:'Finance', mode:'finance', landing:'finance', capabilities:['plans','collections-read','bank-coordination'], owns:'Future payment plans, read-only collections and loan coordination under customer consent/sample restrictions.' },
  { id:'documentation-editor', label:'Documentation', mode:'documents', landing:'documents', capabilities:['documents','registration'], owns:'Sample requirements/reviews/summaries and simulated registration/handover.' },
  { id:'support-editor', label:'Customer Support', mode:'support', landing:'support', capabilities:['support'], owns:'Support categories/conversations and purchase-gated project updates.' },
  { id:'management-reader', label:'Management', mode:'management', landing:'management', capabilities:['reports'], owns:'Established read-only reports and exports; no business mutations.' },
  { id:'administration-editor', label:'Administration', mode:'administration', landing:'administration', capabilities:['administration'], owns:'Existing staff access, three shared contact-display fields and D13 history only.' },
] as const);
export type StaffRoleId = typeof STAFF_ROLES[number]['id'];
export type Capability = typeof STAFF_ROLES[number]['capabilities'][number];
export interface StaffIdentity { id:string; name:string; role:StaffRoleId }
export interface StaffRecord extends StaffIdentity { active:boolean; revision:number; accessRevision:number }
export interface StaffAccessState { schema:1; staff:StaffRecord[] }
export const STAFF_SEEDS:readonly Readonly<StaffIdentity>[] = Object.freeze([
  {id:'inventory-team',name:'Inventory Team (Demo)',role:'inventory-editor'},
  {id:'marketing-team',name:'Marketing Team (Demo)',role:'campaign-editor'},
  {id:'sales-team',name:'Sales Team (Demo)',role:'sales-editor'},
  {id:'finance-team',name:'Finance Team (Demo)',role:'finance-editor'},
  {id:'documentation-team',name:'Documentation Team (Demo)',role:'documentation-editor'},
  {id:'support-team',name:'Customer Support Team (Demo)',role:'support-editor'},
  {id:'management-team',name:'Management Team (Demo)',role:'management-reader'},
  {id:'administration-team',name:'Administration Team (Demo)',role:'administration-editor'},
].map(x=>Object.freeze(x as StaffIdentity)));
export const newStaffAccess=():StaffAccessState=>({schema:1,staff:STAFF_SEEDS.map(s=>({...s,active:true,revision:0,accessRevision:0}))});
// Single-line identity labels must reject control characters.
// eslint-disable-next-line no-control-regex
export const staffNameValid=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=80&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(v);
export function validRegistry(s:DemoState):StaffAccessState|null {
  const a=s.staffAccess;
  if(s.administrationSchema!==1||!a||a.schema!==1||!Array.isArray(a.staff)||!a.staff.length)return null;
  const ids=new Set<string>();
  for(const p of a.staff){if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id)||s.profiles.some(c=>c.id===p.id)||!staffNameValid(p.name)||p.name!==p.name.trim()||!STAFF_ROLES.some(r=>r.id===p.role)||typeof p.active!=='boolean'||!Number.isSafeInteger(p.revision)||p.revision<0||!Number.isSafeInteger(p.accessRevision)||p.accessRevision<0)return null;ids.add(p.id);}
  return a;
}
/** An entry is bound to a stable staff ID plus its access revision, not a seed role. */
export function currentStaff(s:DemoState):StaffRecord|null {
  const c=s.workspace.context, a=validRegistry(s),p=a?.staff.find(p=>p.id===c.staffId);
  if(!p||!p.active||p.accessRevision!==c.accessRevision||STAFF_ROLES.find(r=>r.id===p.role)?.mode!==c.mode)return null;
  return p;
}
export function hasStaffMode(s:DemoState,mode:string):boolean { return currentStaff(s)!==null&&s.workspace.context.mode===mode; }
export function staffIdentity(s:DemoState):StaffIdentity {const p=currentStaff(s);if(!p)throw Error('Staff access changed or is unavailable. Select an active profile again.');return {id:p.id,name:p.name,role:p.role};}
export function permits(s:DemoState,capability:Capability):boolean {const p=currentStaff(s);return !!p&&(STAFF_ROLES.find(r=>r.id===p.role)!.capabilities as readonly string[]).includes(capability);}
export function activeStaffChoices(s:DemoState){return (validRegistry(s)?.staff??[]).filter(p=>p.active).map(p=>({id:p.id,name:p.name,role:p.role,label:STAFF_ROLES.find(r=>r.id===p.role)!.label}));}
export function selectStaff(s:DemoState,id:string):DemoState {const p=validRegistry(s)?.staff.find(p=>p.id===id&&p.active);if(!p)throw Error('This staff profile is inactive or unavailable.');const role=STAFF_ROLES.find(r=>r.id===p.role)!;return {...s,revision:s.revision+1,workspace:{...s.workspace,context:{mode:role.mode,staffId:p.id,accessRevision:p.accessRevision,epoch:s.workspace.context.epoch+1}}};}
/** Compatibility entry for established mode navigation; select a real active choice. */
export function selectMode(s:DemoState,mode:DemoMode):DemoState {
  if(mode==='customer')return {...s,revision:s.revision+1,workspace:{...s.workspace,context:{mode,epoch:s.workspace.context.epoch+1}}};
  const p=activeStaffChoices(s).find(p=>STAFF_ROLES.find(r=>r.id===p.role)?.mode===mode);
  if(!p)throw Error('No active staff profile has this role. Choose an available profile.');return selectStaff(s,p.id);
}
export interface StaffInvocation {staffId:string;accessRevision:number}
export function staffInvocation(s:DemoState):StaffInvocation|null {if(s.workspace.context.mode==='customer')return null;const p=currentStaff(s);if(!p)throw Error('Staff access changed. Select a current active profile.');return {staffId:p.id,accessRevision:p.accessRevision};}
export function sameStaffInvocation(s:DemoState,c:StaffInvocation|null):boolean {if(!c)return s.workspace.context.mode==='customer';const p=currentStaff(s);return !!p&&p.id===c.staffId&&p.accessRevision===c.accessRevision;}
/** Historical evidence is validated as recorded; today's role/name is irrelevant. */
export function historicalStaff(v:unknown,role?:string):v is StaffIdentity {const a=v as StaffIdentity;return !!a&&typeof a.id==='string'&&!!a.id&&typeof a.name==='string'&&!!a.name.trim()&&STAFF_ROLES.some(r=>r.id===a.role)&&(!role||a.role===role);}
export function historicalStaffId(s:DemoState,id:unknown):id is string {return typeof id==='string'&&!s.profiles.some(p=>p.id===id)&&(STAFF_SEEDS.some(p=>p.id===id)||!!s.staffAccess?.staff?.some(p=>p.id===id));}

export const recordedStaffId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=180&&!['aarav','meera','arjun'].includes(id)&&!id.startsWith('customer-');
