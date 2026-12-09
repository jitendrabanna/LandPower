import { SalesModal } from './components/SalesCommon.tsx';
import { AdministrationWorkspace } from './components/Administration.tsx';
import { setAdministrationScenario } from './services/mockAdministrationService.ts';
import { currentStaff, activeStaffChoices, selectStaff, STAFF_ROLES, hasStaffMode } from './domain/staffAccess.ts';
import { WebsiteContentWorkspace } from './components/WebsiteContent.tsx';
import { setWebsiteScenario } from './services/mockWebsiteService.ts';
import { ManagementWorkspace } from './components/Management.tsx';
import { readManagement } from './domain/managementTypes.ts';
import { SupportWorkspace } from './components/Support.tsx';
import { supportState } from './domain/supportState.ts';
import { RegistrationWorkspace } from './components/Registration.tsx';
import { HandoverPrint } from './components/RegistrationSummary.tsx';
import { registrationState } from './domain/registrationState.ts';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BRAND } from './config/brand.ts';
import type { DemoMode, DemoState, PaymentResult, Plot, ProfileId } from './domain/types.ts';
import type { DemoSnapshot, DemoStore } from './persistence/demoStorage.ts';
import { navigate, useRoute } from './hooks/useRoute.ts';
import { Header, Footer } from './components/Header.tsx';
import { Icon } from './components/Icon.tsx';
import { initialBrowsePreferences, PlotBrowser } from './components/PlotBrowser.tsx';
import { EMPTY_FILTERS } from './domain/inventory.ts';
import { Account } from './components/Account.tsx';
import { Receipt } from './components/Receipt.tsx';
import { BookingDialog } from './components/BookingDialog.tsx';
import { DemoControls, ResetDialog } from './components/DemoControls.tsx';
import { loadDemoDataset } from './services/mockDatasetService.ts';
import { Workspace } from './components/Workspace.tsx';
import type { WorkspacePreferences } from './components/Workspace.tsx';
import { Campaigns } from './components/Campaigns.tsx';
import type { CampaignPreferences } from './components/Campaigns.tsx';
import { setDemoMode } from './domain/workspace.ts';
import { SalesWorkspace } from './components/SalesWorkspace.tsx';
import type { SalesPreferences } from './components/SalesWorkspace.tsx';
import { EnquiryCapture } from './components/EnquiryCapture.tsx';
import { MyEnquiries } from './components/MyEnquiries.tsx';
import { QuotationView } from './components/QuotationView.tsx';
import type { BookingSalesContext, Quotation } from './domain/salesTypes.ts';
import type { VentureId } from './domain/types.ts';
import { FinanceWorkspace } from './components/FinanceWorkspace.tsx';
import type { FinancePreferences } from './components/FinanceWorkspace.tsx';
import { DocumentsWorkspace } from './components/Documents.tsx';
import type { DocumentsPreferences } from './components/Documents.tsx';
import { CollectionsWorkspace, InstalmentReceiptView } from './components/Collections.tsx';
import type { CollectionsPreferences } from './components/Collections.tsx';
import { BankLoans } from './components/BankLoans.tsx';
import { BankDemoControls } from './components/BankDemoControls.tsx';
import { collections } from './domain/collections.ts';
import { DocumentSummaryView } from './components/DocumentSummary.tsx';
import { readQuotation } from './services/mockSalesService.ts';

const allowWorkspaceRoute=()=>true;
type OpenModal = null | { type: 'controls' } | { type: 'reset'; fromControls: boolean } | { type: 'enquiry';ventureId:VentureId;plotId?:string;campaignId?:string } | { type: 'booking'; plot: Plot;salesContext?:BookingSalesContext;quotation?:Quotation };
type BookingContinuation = {generation:string;epoch:number;profileId:ProfileId;plotId:string}|null;
export function App({ store }: { store: DemoStore }) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [loadedGeneration, setLoadedGeneration] = useState('');
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [bookingContinuation,setBookingContinuation]=useState<BookingContinuation>(null);
  const generation = snapshot.data.generation;
  useEffect(() => {
    const controller = new AbortController();
    void loadDemoDataset(store, {signal:controller.signal}).then(dataset => {
      if (!controller.signal.aborted) setLoadedGeneration(dataset.generation);
    }).catch(error => {
      if (!controller.signal.aborted && !(error instanceof DOMException && error.name === 'AbortError')) setLoadError('The demo could not finish loading. Please retry.');
    });
    return () => controller.abort();
  }, [store, generation, retry]);
  if (loadedGeneration !== generation) return <><main className="demo-loading"><span className="demo-badge">Demo / Simulated</span><h1>{BRAND.name}</h1><p>{BRAND.descriptor}</p><div role="status">{loadError || <><span className="spinner" />Loading saved demo…</>}</div>{loadError && <button className="button primary" onClick={() => {setLoadError(''); setRetry(value => value + 1);}}>Retry loading</button>}</main><Footer /></>;
  // A reset changes generation and unmounts any in-flight booking component.
  if(snapshot.data.workspace.context.mode!=='customer'&&!currentStaff(snapshot.data))return <RevokedAccess store={store} state={snapshot.data}/>;
  return <CustomerDemo key={snapshot.data.generation+':'+snapshot.data.workspace.context.epoch+':'+(currentStaff(snapshot.data)?.accessRevision??'customer')} store={store} snapshot={snapshot} bookingContinuation={bookingContinuation} onBookingContinuation={setBookingContinuation}/>;
}
function CustomerDemo({ store, snapshot,bookingContinuation,onBookingContinuation }: { store: DemoStore; snapshot: DemoSnapshot;bookingContinuation:BookingContinuation;onBookingContinuation:(value:BookingContinuation)=>void }) {
  const { data: state, error } = snapshot;
  const navigationGuard=useRef<(proceed?:()=>void)=>boolean>(()=>true);
  const setNavigationGuard=useCallback((guard:(proceed?:()=>void)=>boolean)=>{navigationGuard.current=guard;},[]);
  const canNavigate=useCallback((proceed?:()=>void)=>navigationGuard.current(proceed),[]);
  const route = useRoute(store.remote?allowWorkspaceRoute:canNavigate);
  const [modal, setModal] = useState<OpenModal>(()=>{
    if(bookingContinuation&&state.workspace.context.mode==='customer'&&state.generation===bookingContinuation.generation&&state.profileId===bookingContinuation.profileId&&state.workspace.context.epoch===bookingContinuation.epoch){
      const plot=state.catalog.plots.find(p=>p.id===bookingContinuation.plotId);
      if(plot)return {type:'booking',plot};
    }
    return null;
  });
  const [selectedIds, setSelectedIds] = useState<Partial<Record<ProfileId, string>>>({});
  const [browse, setBrowse] = useState(initialBrowsePreferences);
  const [workspacePreferences,setWorkspacePreferences]=useState<WorkspacePreferences>({ventureId:'grove',plotId:'RO-012',search:'',status:''});
  const [campaignPreferences,setCampaignPreferences]=useState<CampaignPreferences>({ventureId:'grove',selectedId:'',status:''});
  const [documentsPreferences,setDocumentsPreferences]=useState<DocumentsPreferences>({tab:'cases',ventureId:'grove',search:'',readiness:'',caseId:'',versionId:''});
  const [collectionsPreferences,setCollectionsPreferences]=useState<CollectionsPreferences>({search:'',venture:'',status:'',selectedId:''});
  const [financePreferences,setFinancePreferences]=useState<FinancePreferences>({selectedId:'',status:''});
  const [salesPreferences,setSalesPreferences]=useState<SalesPreferences>(()=>(store.viewState.sales as SalesPreferences)??{ventureId:'grove',selectedId:'',search:'',progress:''});
  useEffect(()=>{store.viewState.sales=salesPreferences;},[store,salesPreferences]);
  useEffect(()=>{if(!store.remote)return;const leave=(e:Event)=>{if(!canNavigate())e.preventDefault();};const navigate=(e:Event)=>{if(!canNavigate((e as CustomEvent<()=>void>).detail))e.preventDefault();};window.addEventListener('radiant-portal-leave',leave);window.addEventListener('radiant-workspace-navigate',navigate);return()=>{window.removeEventListener('radiant-portal-leave',leave);window.removeEventListener('radiant-workspace-navigate',navigate);};},[store,canNavigate]);
  const [enquirySelection,setEnquirySelection]=useState<Partial<Record<ProfileId,string>>>({});
  const [enquiryMessage,setEnquiryMessage]=useState('');
  const [announcement, setAnnouncement] = useState('');
  const profile = state.profiles.find(p => p.id === state.profileId)!;
  const purchases = state.purchases.filter(p => p.profileId === state.profileId);
  const receipt = route.view === 'receipt' ? (hasStaffMode(state,'finance')?state.purchases:state.workspace.context.mode==='customer'?purchases:[]).find(p => p.id === route.receiptId) : undefined;
  const selectPurchase = (id: string) => setSelectedIds(ids => ({...ids, [state.profileId]:id}));
  const availableOnly = route.view === 'explore' && route.availableOnly;
  useEffect(() => {
    if (availableOnly) setBrowse(p => ({...p, ventures:{...p.ventures, [p.ventureId]:{...p.ventures[p.ventureId], filters:{...EMPTY_FILTERS, status:'Available'}}}}));
  }, [availableOnly]);
  useEffect(() => {
    if (receipt) setSelectedIds(ids => ({...ids, [receipt.profileId]:receipt.id}));
  }, [receipt]);
  const routeKey = route.view === 'receipt' ? `receipt/${route.receiptId}` : route.view;
  const previousRoute = useRef(routeKey);
  useEffect(() => {
    if (previousRoute.current === routeKey) return;
    previousRoute.current = routeKey;
    document.getElementById('main')?.focus({preventScroll:true});
    window.scrollTo({top:0, behavior:'instant'});
  }, [routeKey]);
  useEffect(() => {
    document.title = route.view==='administration'?'Administration | '+BRAND.name:route.view==='website-content'?'Website Content | '+BRAND.name:route.view==='management'?'Management | '+BRAND.name:route.view==='support'?'Customer Support | '+BRAND.name:route.view==='registration'?'Registration & Handover | '+BRAND.name:route.view==='handover-summary'?'Demo handover summary | '+BRAND.name:route.view==='bank-loans'?'Bank & Loans | '+BRAND.name:route.view==='collections'?'Collections | '+BRAND.name:route.view==='instalment-receipt'?'Demo Instalment Receipt | '+BRAND.name:route.view==='documents'?'Documents | '+BRAND.name:route.view==='document-summary'?'Demo agreement summary | '+BRAND.name:route.view==='finance'?'Payment Plans | '+BRAND.name:route.view==='sales'?`Sales | ${BRAND.name}`:route.view==='enquiries'?`My Enquiries | ${BRAND.name}`:route.view==='quotation'?`Demo Quotation | ${BRAND.name}`:route.view === 'campaigns' ? `Campaigns | ${BRAND.name}` : route.view === 'workspace' ? `Workspace | ${BRAND.name}` : route.view === 'account' ? `My Account | ${BRAND.name}` : route.view === 'receipt' ? `Demo Receipt | ${BRAND.name}` : window.location.hash ? `Explore Plots | ${BRAND.name}` : BRAND.title;
  }, [route.view]);
  useEffect(() => {
    const close = () => setModal(null);
    window.addEventListener('hashchange', close);
    return () => window.removeEventListener('hashchange', close);
  }, []);
  const update = (change: (state: DemoState) => DemoState): boolean => {
    try { store.update(change); return true; } catch { return false; }
  };
  const changeProfile = (id: ProfileId): boolean => {
    if(!canNavigate(()=>changeProfile(id)))return false;
    setEnquiryMessage('');
    const success = update(s => ({ ...s, profileId: id, revision: s.revision + 1,workspace:{...s.workspace,context:{...s.workspace.context,epoch:s.workspace.context.epoch+(s.profileId===id?0:1)}} }));
    if (success) setAnnouncement(`Switched to ${state.profiles.find(p => p.id === id)?.name}.`);
    return success;
  };
  const changeBookingProfile=(id:ProfileId):boolean=>{
    const current=store.getSnapshot().data;
    if(modal?.type!=='booking'||modal.salesContext||current.workspace.context.mode!=='customer'||!current.profiles.some(p=>p.id===id))return false;
    onBookingContinuation({generation:current.generation,epoch:current.workspace.context.epoch+(current.profileId===id?0:1),profileId:id,plotId:modal.plot.id});
    if(changeProfile(id))return true;
    onBookingContinuation(null);return false;
  };
  const changePayment = (result: PaymentResult) => {
    if (update(s => ({ ...s, nextPayment: result, revision: s.revision + 1 }))) setAnnouncement(`Next simulated payment: ${result}.`);
  };
  const reset = () => {
    try { store.reset(); navigate('explore'); } catch { setModal(null); }
  };
  const commitMode=(mode:DemoMode)=>{
    if(store.remote){window.open('/','_blank','noopener,noreferrer');return;}
    if(!update(s=>setDemoMode(s,mode))) return;
    setModal(null);
    if(mode==='administration'){navigate('administration');
    } else if(mode==='management'){navigate('management');
    } else if(mode==='support'){navigate('support');
    } else if(mode==='documents'){setDocumentsPreferences(p=>({...p,ventureId:browse.ventureId}));navigate('documents');
    } else if(mode==='finance'){navigate('finance');
    } else if(mode==='sales') {setSalesPreferences(p=>({...p,ventureId:browse.ventureId}));navigate('sales');
    } else if(mode==='marketing') {
      setCampaignPreferences(p=>({...p,ventureId:browse.ventureId}));navigate('campaigns');
    } else if(mode==='staff') {
      setWorkspacePreferences(p=>({...p,ventureId:browse.ventureId,plotId:browse.ventures[browse.ventureId].selectedId}));
      navigate('workspace');
    } else {
      const ventureId=state.workspace.context.mode==='documents'?documentsPreferences.ventureId:['finance','support','management','administration'].includes(state.workspace.context.mode)?browse.ventureId:state.workspace.context.mode==='sales'?salesPreferences.ventureId:state.workspace.context.mode==='marketing'?campaignPreferences.ventureId:workspacePreferences.ventureId;
      setBrowse(p=>({...p,ventureId,ventures:{...p.ventures,[ventureId]:{...p.ventures[ventureId],selectedId:state.workspace.context.mode==='sales'?(state.sales.enquiries.find(e=>e.id===salesPreferences.selectedId)?.plotId||p.ventures[ventureId].selectedId):['finance','marketing','documents','support','management','administration'].includes(state.workspace.context.mode)?p.ventures[ventureId].selectedId:workspacePreferences.plotId||p.ventures[ventureId].selectedId}}}));
      navigate('explore');
    }
  };
  const changeMode=(mode:DemoMode)=>{if(canNavigate(()=>commitMode(mode)))commitMode(mode);};
  const chooseStaff=(id:string)=>{const commit=()=>{if(update(s=>selectStaff(s,id))){setModal(null);navigate(STAFF_ROLES.find(r=>r.id===currentStaff(store.getSnapshot().data)?.role)!.landing);}};if(canNavigate(commit))commit();};
  const selectEnquiry=(id:string)=>{const commit=()=>{setEnquirySelection(p=>({...p,[state.profileId]:id}));setEnquiryMessage('');};if(canNavigate(commit))commit();};
  const continueEnquiry=async(plot:Plot,salesContext:BookingSalesContext)=>{
    if(!canNavigate(()=>void continueEnquiry(plot,salesContext)))return;
    const start=store.getSnapshot().data;
    let quotation:Quotation|undefined;
    if(salesContext.quotationId){
      const result=await readQuotation(store,salesContext.enquiryId,salesContext.quotationId,{signal:new AbortController().signal});
      if(!result.ok){setAnnouncement(result.message);return;}quotation=result.value;
    }
    const latest=store.getSnapshot().data;
    if(latest.profileId!==start.profileId||latest.generation!==start.generation||latest.workspace.context.epoch!==start.workspace.context.epoch)return;
    setEnquiryMessage('');setModal({type:'booking',plot:latest.catalog.plots.find(p=>p.id===plot.id)!,salesContext,quotation});
  };
  return <>
    <a className="skip-link" href="#main" onClick={event => { event.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
    {!store.remote&&<Header view={route.view} state={state} onProfile={changeProfile} onControls={() => setModal({ type: 'controls' })} />}
    {error && <div className="storage-warning" role="alert"><Icon name="warning" /><span>{error}</span><button className="text-button" onClick={() => setModal({ type: 'reset', fromControls: false })}>Reset Demo</button></div>}
    {routePermitted(state,route.view)?<>
    {route.view==='administration'&&<AdministrationWorkspace state={state} store={store} onGuard={setNavigationGuard} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})}/>}
    {route.view==='bank-loans'&&<BankLoans key={state.workspace.context.epoch+(route.origin?.id??route.referralId??'')} state={state} store={store} origin={route.origin} referralId={route.referralId} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})} onGuard={setNavigationGuard}/>}
    {route.view==='website-content'&&<WebsiteContentWorkspace key={state.generation+':'+state.workspace.context.epoch} state={state} store={store} onGuard={setNavigationGuard} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})}/>}
    {route.view === 'campaigns' && <Campaigns state={state} store={store} preferences={campaignPreferences} onPreferences={setCampaignPreferences} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})} onGuard={setNavigationGuard}/>}
    {route.view==='registration'&&<RegistrationWorkspace key={state.generation+':'+state.workspace.context.epoch} state={state} store={store} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})} onGuard={setNavigationGuard}/>}
    {route.view==='handover-summary'&&<HandoverPrint key={state.generation+':'+state.workspace.context.epoch+':'+route.summaryId} state={state} store={store} bookingId={route.bookingId} caseId={route.caseId} summaryId={route.summaryId}/>}
    {route.view==='documents'&&<DocumentsWorkspace key={state.workspace.context.epoch} state={state} store={store} preferences={documentsPreferences} onPreferences={setDocumentsPreferences} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})} onGuard={setNavigationGuard}/>}
    {route.view==='document-summary'&&<DocumentSummaryView key={state.workspace.context.epoch+route.summaryId} state={state} store={store} caseId={route.caseId} summaryId={route.summaryId}/>}
    {route.view==='collections'&&<CollectionsWorkspace key={state.workspace.context.epoch} state={state} store={store} preferences={collectionsPreferences} onPreferences={setCollectionsPreferences} onCustomer={()=>changeMode('customer')}/>}
    {route.view==='instalment-receipt'&&<InstalmentReceiptView key={state.workspace.context.epoch+route.bookingId+route.receiptId} state={state} store={store} bookingId={route.bookingId} receiptId={route.receiptId}/>}
    {route.view==='finance'&&<FinanceWorkspace state={state} store={store} preferences={financePreferences} onPreferences={setFinancePreferences} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})} onGuard={setNavigationGuard}/>}
    {route.view==='management'&&<ManagementWorkspace key={state.generation+':'+state.workspace.context.epoch} state={state} store={store} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})}/>}
    {route.view==='support'&&<SupportWorkspace key={state.generation+':'+state.workspace.context.epoch} state={state} store={store} onGuard={setNavigationGuard} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})}/>}
    {route.view==='sales'&&<SalesWorkspace state={state} store={store} preferences={salesPreferences} onPreferences={setSalesPreferences} onCustomer={()=>changeMode('customer')} onControls={()=>setModal({type:'controls'})} onGuard={setNavigationGuard}/>}
    {route.view==='enquiries'&&<MyEnquiries key={state.profileId} state={state} store={store} selectedId={enquirySelection[state.profileId]??''} onSelect={selectEnquiry} onContinue={(plot,context)=>void continueEnquiry(plot,context)} onPurchase={id=>{selectPurchase(id);navigate('account');}} onGuard={setNavigationGuard} initialMessage={enquiryMessage}/>}
    {route.view==='quotation'&&<QuotationView key={state.profileId+state.workspace.context.mode+route.quotationId} state={state} store={store} enquiryId={route.enquiryId} quotationId={route.quotationId}/>}
    {route.view === 'workspace' && <Workspace state={state} store={store} preferences={workspacePreferences} onPreferences={setWorkspacePreferences} onCustomer={()=>changeMode('customer')} onGuard={setNavigationGuard}/>}
    {route.view === 'explore' && <PlotBrowser store={store} preferences={browse} onPreferences={setBrowse} state={state} storageError={error} onEnquire={(ventureId,plotId,campaignId)=>{if(state.workspace.context.mode==='customer')setModal({type:'enquiry',ventureId,plotId,campaignId});else changeMode('customer');}} onBook={plot => {if(state.workspace.context.mode==='customer') setModal({ type: 'booking', plot });else changeMode('customer');}} />}
    {route.view === 'account' && <Account key={state.workspace.context.epoch} onGuard={setNavigationGuard} store={store} state={state} profile={profile} purchases={purchases} selectedId={selectedIds[state.profileId] ?? ''} onSelect={selectPurchase} />}
    {route.view === 'receipt' && <Receipt store={store} state={state} purchase={receipt} finance={state.workspace.context.mode==='finance'} />}
    </>:<main id="main" className="main"><h1>This workspace is unavailable to your current role.</h1><button className="button secondary" onClick={()=>setModal({type:'controls'})}>Choose a profile</button></main>}
    {!store.remote&&<Footer />}
    {modal?.type==='enquiry'&&<EnquiryCapture key={state.profileId} state={state} store={store} ventureId={modal.ventureId} plotId={modal.plotId} sourceCampaignId={modal.campaignId} onClose={()=>setModal(null)} onCreated={(id,message)=>{setEnquirySelection(p=>({...p,[state.profileId]:id}));setEnquiryMessage(message??'');setModal(null);navigate('enquiries');}}/>}
    {modal?.type === 'booking' && <BookingDialog salesContext={modal.salesContext} sharedQuotation={modal.quotation} key={`${state.profileId}:${modal.plot.ventureId}:${modal.plot.id}`} state={state} plot={modal.plot} store={store} onProfile={changeBookingProfile} onClose={() => {onBookingContinuation(null);setModal(null);}} onSuccess={purchase => {
      if (store.getSnapshot().data.profileId !== purchase.profileId) return;
      selectPurchase(purchase.id); setModal(null); setAnnouncement(`Demo booking confirmed. Reference ${purchase.id}.`); navigate('account');
    }} />}
    {modal?.type==='controls'&&store.remote&&<SalesModal title="Administrator workspace" context="AUTHENTICATED ACCOUNT" onClose={()=>setModal(null)}><p>{currentStaff(state)?.name} remains the actor in every workspace. Changes are saved through the server.</p><p>Demo settings belong to the separate browser simulation.</p><a href="/#explore?mode=local" target="_blank" rel="noreferrer">Open browser simulation</a></SalesModal>}
    {modal?.type === 'controls' && !store.remote && <DemoControls choices={activeStaffChoices(state)} currentStaffId={currentStaff(state)?.id} onStaff={chooseStaff} administrationResult={hasStaffMode(state,'administration')?state.administration?.nextAction:undefined} onAdministrationResult={value=>update(s=>setAdministrationScenario(s,value))} websiteResult={state.websiteContent?.nextAction} onWebsiteResult={value=>update(s=>setWebsiteScenario(s,value))} managementResult={readManagement(state.management).nextRefresh} onManagementResult={nextRefresh=>update(s=>({...s,management:{...readManagement(s.management),nextRefresh}}))} supportResult={supportState(state).nextAction} onSupportResult={nextAction=>update(s=>({...s,revision:s.revision+1,support:{...supportState(s),nextAction}}))} registrationResult={registrationState(state).nextAction} onRegistrationResult={nextAction=>update(s=>({...s,revision:s.revision+1,registration:{...registrationState(s),nextAction}}))} bankControls={<BankDemoControls state={state} store={store}/>} instalmentResult={collections(state).nextPayment} onInstalmentResult={nextPayment=>update(s=>({...s,revision:s.revision+1,collections:{...collections(s),nextPayment}}))} documentResult={state.documents.nextAction} onDocumentResult={nextAction=>update(s=>({...s,revision:s.revision+1,documents:{...s.documents,nextAction}}))} financeResult={state.finance.nextAction} onFinanceResult={nextAction=>update(s=>({...s,revision:s.revision+1,finance:{...s.finance,nextAction}}))} salesResult={state.sales.nextAction} onSalesResult={nextAction=>update(s=>({...s,revision:s.revision+1,sales:{...s.sales,nextAction}}))} marketingResult={state.workspace.nextMarketing} onMarketingResult={nextMarketing=>update(s=>({...s,revision:s.revision+1,workspace:{...s.workspace,nextMarketing}}))} mode={state.workspace.context.mode} onMode={changeMode} saveResult={state.workspace.nextSave} onSaveResult={nextSave=>update(s=>({...s,revision:s.revision+1,workspace:{...s.workspace,nextSave}}))} result={state.nextPayment} onResult={changePayment} onClose={() => setModal(null)} onReset={() => setModal({ type: 'reset', fromControls: true })} />}
    {modal?.type === 'reset' && <ResetDialog onCancel={() => setModal(modal.fromControls ? { type: 'controls' } : null)} onConfirm={reset} />}
    <div id="announcer" className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
  </>;
}

function routePermitted(s:DemoState,view:string){
 if(view==='explore')return true;
 if(s.workspace.context.mode==='customer')return ['account','receipt','enquiries','quotation','document-summary','instalment-receipt','handover-summary','bank-loans'].includes(view);
 const p=currentStaff(s);if(!p)return false;
 const views:Record<string,string[]>={'inventory-editor':['workspace'],'campaign-editor':['campaigns','website-content'],'sales-editor':['sales','quotation','bank-loans'],'finance-editor':['finance','collections','bank-loans','receipt','instalment-receipt'],'documentation-editor':['documents','document-summary','registration','handover-summary'],'support-editor':['support'],'management-reader':['management'],'administration-editor':['administration']};return views[p.role].includes(view);
}
function RevokedAccess({store,state}:{store:DemoStore;state:DemoState}){
 const [error,setError]=useState('');
 const choose=(id:string)=>{try{const next=store.update(s=>selectStaff(s,id));navigate(STAFF_ROLES.find(r=>r.id===currentStaff(next)?.role)!.landing);}catch{setError('The selected profile is unavailable. Reload current choices.');}};
 return <><main id="main" className="main administration-main"><span className="demo-badge">Demo / Simulated</span><h1>{BRAND.name}</h1><h2>Staff access changed or is unavailable</h2><p>Protected work has been closed. Select an active profile for fresh access. Your separately selected customer has not changed.</p>{error&&<p role="alert">{error}</p>}<div className="admin-actions">{activeStaffChoices(state).map(p=><button className="button secondary" key={p.id} onClick={()=>choose(p.id)}>{p.name} · {p.label} · {p.id}</button>)}</div><button className="button secondary" onClick={()=>{store.update(s=>setDemoMode(s,'customer'));navigate('explore');}}>View customer site</button></main><Footer/></>;
}
