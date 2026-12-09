import type { DemoState, DemoMode } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { staffInvocation, sameStaffInvocation } from '../domain/staffAccess.ts';

/** Final synchronous check for an already scope-validated, visible print view. */
export function validatePrintContext(store:DemoStore,reviewed:DemoState,modes:DemoMode[]){
  const s=store.readForReport();
  if(s.generation!==reviewed.generation||s.profileId!==reviewed.profileId||s.workspace.context.epoch!==reviewed.workspace.context.epoch||!modes.includes(s.workspace.context.mode)||!sameStaffInvocation(s,staffInvocation(reviewed)))throw Error('Access or this print view changed. Reopen the record with current access.');
}
export async function printCurrentView(store:DemoStore,reviewed:DemoState,modes:DemoMode[]){
  try{if(store.remote)await store.remote.authorize();validatePrintContext(store,reviewed,modes);window.print();}catch{window.alert('Access or this print view changed. Reopen the record with current access.');}
}
