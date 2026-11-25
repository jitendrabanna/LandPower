import type { DemoState } from '../domain/types.ts';
import type { DocumentState } from '../domain/documentTypes.ts';
import { createDocumentCase, newDocuments, validateDocuments } from '../domain/documents.ts';

export function readDocuments(value:unknown,state:Omit<DemoState,'documents'>,at=new Date().toISOString()):DocumentState {
  try {
    if(value===undefined){
      if(state.workspace.context.mode==='documents'||state.workspace.history.some(h=>h.entity==='document'))throw Error('Missing document configuration.');
      const next={...state,documents:newDocuments(state.catalog.ventures)};
      for(const p of state.purchases)createDocumentCase(next,p.id,at,true);
      validateDocuments(next);return next.documents;
    }
    const documents=structuredClone(value) as DocumentState;validateDocuments({...state,documents});return documents;
  }catch{throw Error('Saved document data could not be read. Original records are retained. Restore a supported copy or explicitly Reset Demo.');}
}
