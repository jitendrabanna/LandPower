import { useEffect, useState } from 'react';

export type Route = {view:'handover-summary';bookingId:string;caseId:string;summaryId:string} | {view:'bank-loans';origin?:{kind:'enquiry'|'booking';id:string};referralId?:string} | { view: 'workspace'|'campaigns'|'sales'|'enquiries'|'finance'|'documents'|'collections'|'registration'|'support'|'management'|'website-content'|'administration' } | {view:'instalment-receipt';bookingId:string;receiptId:string} | {view:'document-summary';caseId:string;summaryId:string} | {view:'quotation';enquiryId:string;quotationId:string} | { view: 'explore'; availableOnly: boolean } | { view: 'account' } | { view: 'receipt'; receiptId: string };
export function useRoute(canNavigate:(proceed?:()=>void)=>boolean=()=>true): Route {
  const [hash,setHash]=useState(()=>window.location.hash);
  useEffect(()=>{
    const change=()=>{
      if(window.location.hash===hash) return;
      const target=window.location.hash;
      if(canNavigate(()=>{window.location.hash=target;setHash(target);})) setHash(target);
      else window.history.replaceState(null,'',hash||window.location.pathname);
    };
    window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);
  },[hash,canNavigate]);
  if(hash.startsWith('#bank-loans')){const [,kind,id]=hash.split('/');return {view:'bank-loans',...((kind==='enquiry'||kind==='booking')&&id?{origin:{kind,id}}:kind==='referral'&&id?{referralId:id}:{})};}
  if(hash==='#administration')return {view:'administration'};
  if(hash==='#website-content')return {view:'website-content'};
  if(hash==='#management')return {view:'management'};
  if(hash==='#support')return {view:'support'};
  if(hash==='#campaigns')return {view:'campaigns'};
  if(hash==='#registration')return {view:'registration'};
  if(hash.startsWith('#handover-summary/')){const [,bookingId,caseId,summaryId]=hash.split('/');return {view:'handover-summary',bookingId,caseId,summaryId};}
  if(hash==='#documents')return {view:'documents'};
  if(hash.startsWith('#document-summary/')){const parts=hash.split('/');return {view:'document-summary',caseId:parts[1]??'',summaryId:parts[2]??''};}
  if(hash==='#collections')return {view:'collections'};
  if(hash.startsWith('#instalment-receipt/')){const parts=hash.split('/');return {view:'instalment-receipt',bookingId:parts[1]??'',receiptId:parts[2]??''};}
  if(hash==='#finance')return {view:'finance'};
  if(hash==='#sales')return {view:'sales'};
  if(hash==='#enquiries')return {view:'enquiries'};
  if(hash.startsWith('#quotation/')){const parts=hash.split('/');return {view:'quotation',enquiryId:parts[1]??'',quotationId:parts[2]??''};}
  if(hash==='#workspace') return {view:'workspace'};
  if (hash.startsWith('#receipt/')) {
    try { return { view: 'receipt', receiptId: decodeURIComponent(hash.slice(9)) }; }
    catch { return { view: 'receipt', receiptId: '' }; }
  }
  return (hash === '#account'||hash.startsWith('#account/')) ? { view: 'account' } : { view: 'explore', availableOnly: hash.split('?')[0] === '#explore/available' };
}
export function navigate(view: string): void {
  if(view==='explore'||view==='explore/available'){
    window.location.hash=view+'?mode=local';window.scrollTo({top:0,behavior:'instant'});return;
  }
  window.location.hash = ['campaigns','workspace','explore','explore/available','account','sales','enquiries','finance','documents','collections','registration','support','management','website-content','administration'].includes(view)||view.startsWith('bank-loans')||view.startsWith('quotation/')||view.startsWith('handover-summary/')||view.startsWith('document-summary/')||view.startsWith('instalment-receipt/') ? view : `receipt/${encodeURIComponent(view)}`;
  window.scrollTo({ top: 0, behavior: 'instant' });
}
