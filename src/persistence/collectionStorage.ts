import type { CollectionsState } from '../domain/collectionTypes.ts';
import { newCollections } from '../domain/collections.ts';

/** Add configuration once; retain evidence verbatim for purchase-scoped validation. */
export function readCollections(value:unknown):CollectionsState {
  if(value===undefined)return newCollections();
  const v=value as CollectionsState;
  if(!v||v.version!==1||!['success','failure'].includes(v.nextPayment)||![v.attempts,v.payments,v.allocations,v.receipts,v.events,v.recovery].every(Array.isArray)||!v.revisions||typeof v.revisions!=='object'||Array.isArray(v.revisions))throw Error('Saved collections use an unreadable or unsupported format. Original records are retained.');
  return structuredClone(v);
}
