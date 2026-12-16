/** Routes and execution capabilities; account identity never changes with a module. */
export const WORKSPACE_MODULES = [
  {id:'workspace',label:'Inventory',mode:'staff',role:'inventory-editor',description:'Plot details, availability and inventory change requests.'},
  {id:'campaigns',label:'Marketing',mode:'marketing',role:'campaign-editor',description:'Campaigns, targeting and offers.'},
  {id:'website-content',label:'Website content',mode:'marketing',role:'campaign-editor',description:'Draft, preview and publish supplementary content.'},
  {id:'sales',label:'Sales enquiries',mode:'sales',role:'sales-editor',description:'Customer conversations, follow-ups, visits and quotations.'},
  {id:'finance',label:'Finance',mode:'finance',role:'finance-editor',description:'Payment plans and accepted commercial terms.'},
  {id:'collections',label:'Collections',mode:'finance',role:'finance-editor',description:'Read-only payment and balance records.'},
  {id:'bank-loans',label:'Bank & Loans',mode:'finance',role:'finance-editor',description:'Referral coordination after customer authorisation.'},
  {id:'documents',label:'Documentation',mode:'documents',role:'documentation-editor',description:'Requirements, submissions, reviews and summaries.'},
  {id:'registration',label:'Registration & handover',mode:'documents',role:'documentation-editor',description:'Readiness checks and simulated registration milestones.'},
  {id:'support',label:'Customer Support',mode:'support',role:'support-editor',description:'Customer requests, categories and project updates.'},
  {id:'management',label:'Management',mode:'management',role:'management-reader',description:'Read-only operational reports and exports.'},
  {id:'administration',label:'Administration',mode:'administration',role:'administration-editor',description:'Simulation staff registry, shared contact settings and history.'},
] as const;
export type WorkspaceModule=typeof WORKSPACE_MODULES[number]['id'];
