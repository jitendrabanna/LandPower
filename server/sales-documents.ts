import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {bytesHash,displayFile,prepareRequestFile} from './request-files.ts';
import type {SalesWorkspaceService} from './sales-workspace.ts';
import {canonical,exact,fail,text,uuid} from './security.ts';
import {SALES_DOCUMENT_TYPES,SALES_DOCUMENT_REMARKS_LIMIT,salesExtension,salesFilename} from '../src/domain/salesDocuments.ts';
import type {SalesDocumentVersion,SalesUploadType} from '../src/domain/salesDocuments.ts';
import type {SalesActivityItem} from '../src/domain/salesWorkspace.ts';

type StaffLabel=(row:{name:string;login:string})=>string;
export async function salesDocuments(db:PoolClient,ref:string,label:StaffLabel):Promise<SalesDocumentVersion[]>{
 const {rows}=await db.query(`SELECT v.*,a.name,a.login,c.pages AS approved_pages
 FROM rt_sales_document_index v JOIN rt_accounts a ON a.id=v.uploaded_by
 LEFT JOIN LATERAL (SELECT pages FROM rt_request_display_copies WHERE source_version=v.request_version
 ORDER BY revision DESC LIMIT 1) c ON true
 WHERE v.enquiry_ref=$1 ORDER BY v.created_at,v.id`,[ref]);
 return rows.map(r=>({id:r.id,documentId:r.document_id,type:r.kind,sequence:r.sequence,number:r.number,
  current:r.id===r.current_version,removed:!!r.removed_at,extension:r.extension,uploadedBy:label(r),
  createdAt:r.created_at.toISOString(),size:r.size,pages:r.approved_pages??r.pages,remarks:r.remarks,privateUpload:!r.request_version}));
}

// Derive internal events from the committed versions themselves. Nothing is
// written to customer Activity, message history or the outbound queue.
export async function salesDocumentActivity(db:PoolClient,ref:string,label:StaffLabel):Promise<SalesActivityItem[]>{
 const {rows}=await db.query(`SELECT v.id,v.kind,v.sequence,v.extension,v.number,event.*,a.name,a.login
 FROM rt_sales_document_versions v CROSS JOIN LATERAL (VALUES
 (CASE WHEN v.number=1 THEN 'document-uploaded' ELSE 'document-replaced' END,v.uploaded_by,v.created_at),
 ('document-removed',v.removed_by,v.removed_at)) event(action,actor,at)
 JOIN rt_accounts a ON a.id=event.actor WHERE v.enquiry_ref=$1
 AND (v.request_version IS NULL OR event.action='document-removed')`,[ref]);
 return rows.map(r=>({id:r.action+'-'+r.id,kind:r.action,actor:label(r),at:r.at.toISOString(),
  document:{type:r.kind,sequence:r.sequence,number:r.number,extension:r.extension}}));
}

export class SalesDocumentService {
 readonly sales:SalesWorkspaceService;
 constructor(sales:SalesWorkspaceService){this.sales=sales;}
 async preview(session:string,ref:string,document:string,version:string){
  const row=await this.sales.service.transaction(async db=>{
   await this.sales.bind(db,session,ref);
   // Never fall back to a customer original, including for historical versions.
   const {rows}=await db.query(`SELECT v.request_version IS NULL AS private,
    CASE WHEN v.request_version IS NULL THEN v.original ELSE c.bytes END AS bytes,
    CASE WHEN v.request_version IS NULL THEN v.checksum ELSE c.checksum END AS checksum,
    CASE WHEN v.request_version IS NULL THEN v.mime ELSE c.mime END AS mime,v.pages,v.size
    FROM rt_sales_document_versions v
    LEFT JOIN LATERAL (SELECT bytes,checksum,mime,source_checksum FROM rt_request_display_copies
       WHERE source_version=v.request_version ORDER BY revision DESC LIMIT 1) c ON c.source_checksum=v.checksum
    WHERE v.enquiry_ref=$1 AND v.document_id=$2 AND v.id=$3`,[ref,uuid(document),uuid(version)]);
   return rows[0];
  });
  if(!row?.bytes||bytesHash(row.bytes)!==row.checksum)fail(404,'Document received. Preview unavailable.','preview_missing');
  return row.private?displayFile({...row,filename:'preview'}):row;
 }
 async change(session:string,csrf:string,input:unknown){
  const b=exact(input,['operationId','action','reference','type','documentId','versionId','filename','mime','base64','remarks']);
  const op=uuid(b.operationId),ref=text(b.reference,'Reference',40),type=b.type as SalesUploadType,action=b.action;
  if(!SALES_DOCUMENT_TYPES.includes(type)||!['upload','replace','remove'].includes(String(action))||
    typeof action!=='string'||action==='remove'&&type!=='supporting')fail(400,'Choose a valid document action.','document_type');
  if(action==='upload'&&(b.documentId!==undefined||b.versionId!==undefined))fail(400,'Use Replace for an existing document.');
  const document=action==='upload'?randomUUID():uuid(b.documentId),expected=action==='upload'?null:uuid(b.versionId);
  const remarks=text(b.remarks??'','Remarks',SALES_DOCUMENT_REMARKS_LIMIT,false);
  const {sales}=this,{service}=sales;
  const fingerprint=service.secrets.lookup(canonical({salesDocument:b}));
  const prior=await service.transaction(async db=>{
   const {actor}=await sales.bind(db,session,ref,csrf);
   return sales.prior(db,op,actor.id,fingerprint,'sales-documents');
  });
  if(prior)return prior;
  const extension=salesExtension(typeof b.filename==='string'?b.filename:'');
  if(action!=='remove'&&!extension)fail(415,'Choose a PDF, JPEG or PNG document.','document_type');
  const file=action==='remove'?null:await prepareRequestFile(b.filename,b.base64,b.mime);
  // Reject an image that cannot produce a safe bounded preview before committing.
  if(file)await displayFile(file);
  return service.transaction(async db=>{
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[op]);
   await db.query('SELECT pg_advisory_xact_lock(735104316)');
   const {actor,e}=await sales.bind(db,session,ref,csrf);
   const replay=await sales.prior(db,op,actor.id,fingerprint,'sales-documents');
   if(replay)return replay;
   if(!['New','In progress'].includes(e.progress))fail(409,'This enquiry is no longer editable.','sales_closed');
   let sequence=0,number=1,suffix=extension;
   if(action==='upload'){
    const {rows}=await db.query('SELECT max(sequence) AS last FROM rt_sales_document_versions WHERE enquiry_ref=$1 AND kind=$2',[ref,type]);
    if(type==='supporting')sequence=(rows[0].last??0)+1;
    else if(rows[0].last!==null)fail(409,'This document already exists. Choose Replace.','document_exists');
   }else{
    const {rows}=await db.query(`SELECT sequence,number,extension FROM rt_sales_document_index
     WHERE enquiry_ref=$1 AND kind=$2 AND document_id=$3 AND id=$4 AND id=current_version`,[ref,type,document,expected]);
    const current=rows[0];
    if(!current)fail(409,'The document changed. Refresh before continuing.','sales_stale');
    sequence=current.sequence;
    number=current.number+(file?1:0);
    if(!file)suffix=current.extension;
   }
   const id=file?randomUUID():expected!;
   if(file){
    await db.query(`INSERT INTO rt_sales_document_versions
     (id,document_id,enquiry_ref,kind,sequence,number,extension,uploaded_by,mime,size,pages,checksum,remarks,original)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
     [id,document,ref,type,sequence,number,suffix,actor.id,file.mime,file.size,file.pages,file.checksum,remarks,file.bytes]);
   }else await db.query('UPDATE rt_sales_document_versions SET removed_at=clock_timestamp(),removed_by=$1 WHERE enquiry_ref=$2 AND id=$3',[actor.id,ref,id]);
   const result={reference:ref,id,removed:!file,filename:salesFilename({type,sequence,extension:suffix!})};
   await db.query("INSERT INTO rt_operations(id,actor_id,action,fingerprint,result) VALUES($1,$2,'sales-documents',$3,$4)",[op,actor.id,fingerprint,JSON.stringify(result)]);
   await db.query('INSERT INTO rt_audit(actor_id,action,target_id) VALUES($1,$2,$3)',[actor.id,'sales_document_'+action,op]);
   return result;
  });
 }
}
