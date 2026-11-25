import { BookingCustomer } from './BookingCustomer.tsx';
import { customerIdentity } from '../domain/customerDirectory.ts';
import { offerForPlot } from '../domain/offers.ts';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { BRAND } from '../config/brand.ts';
import { ventureLabel, plotNumber } from '../domain/catalog.ts';
import { priceFor } from '../domain/pricing.ts';
import { validateCustomer } from '../domain/validation.ts';
import { prepareBankAssistance } from '../domain/funding.ts';
import { createRequestId } from '../domain/attempts.ts';
import { quoteFor } from '../domain/quote.ts';
import type { BookingRequest, Customer, CustomerErrors, DemoState, Plot, ProfileId, Purchase } from '../domain/types.ts';
import type { DemoStore } from '../persistence/demoStorage.ts';
import { simulateBooking } from '../services/mockBookingService.ts';
import { money } from '../utils/format.ts';
import { bookingMessage } from '../utils/customerMessages.ts';
import { Icon } from './Icon.tsx';
import { Exclusions, Modal, PlotFacts, PriceBreakdown } from './shared.tsx';
import type { BookingSalesContext, Quotation } from '../domain/salesTypes.ts';
import { activePlans, bookingPlan, planSelection, selectionIssue } from '../domain/paymentPlans.ts';
import { PlanChoice, PlanSummary, planLabel } from './PaymentSchedule.tsx';
import { commercialDifferences } from '../domain/sales.ts';

export function BookingDialog({ state, plot: initialPlot, store, onProfile, onClose, onSuccess, salesContext, sharedQuotation }: {
  salesContext?:BookingSalesContext; sharedQuotation?:Quotation;
  state: DemoState; plot: Plot; store: DemoStore; onProfile: (id: ProfileId) => boolean;
  onClose: () => void; onSuccess: (purchase: Purchase) => void;
}) {
  const [reviewed,setReviewed]=useState(()=>({plot:structuredClone(initialPlot),venture:structuredClone(state.catalog.ventures.find(v=>v.id===initialPlot.ventureId)!),offer:structuredClone(offerForPlot(initialPlot,state.catalog,state.purchases))}));
  const plot=reviewed.plot;
  const quotedPlan=sharedQuotation?.snapshot.paymentPlan;
  const quotedVersionId=quotedPlan?.kind==='selected'?quotedPlan.plan.versionId:undefined;
  const [draft, setDraft] = useState<BookingRequest>(() => {
    const profile = state.profiles.find(p => p.id === state.profileId)!;
    return { requestId:createRequestId(), generation: state.generation, quote:quoteFor(plot,state),contextEpoch:state.workspace.context.epoch, ventureId: plot.ventureId, plotId: plot.id, profileId: profile.id,
      ...(salesContext?{salesContext}:{}),
      paymentPlan:bookingPlan(quotedPlan?.kind==='selected'&&!activePlans(state,plot.ventureId).some(p=>p.id===quotedVersionId)?quotedPlan:planSelection(state,plot.ventureId,priceFor(plot,offerForPlot(plot,state.catalog,state.purchases)),sharedQuotation?.snapshot.paymentPlan?.kind==='selected'?sharedQuotation.snapshot.paymentPlan.plan.versionId:undefined)),
      customer: { name: profile.name, email: profile.email, mobile: profile.mobile }, funding: 'self', bank: state.catalog.banks[0] };
  });
  const [errors, setErrors] = useState<CustomerErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [customerReady,setCustomerReady]=useState(()=>{try{return !!customerIdentity(state,state.profileId);}catch{return false;}});
  const [customerDirty,setCustomerDirty]=useState(false);
  const attempt = useRef<AbortController | null>(null);
  const inputs = useRef<Partial<Record<keyof Customer, HTMLInputElement | null>>>({});
  const errorNotice = useRef<HTMLDivElement>(null);
  useEffect(() => () => attempt.current?.abort(), []);
  useEffect(() => {
    if (error) {
      errorNotice.current?.focus({preventScroll:true});
      errorNotice.current?.scrollIntoView({block:'nearest', behavior:'instant'});
    }
  }, [error]);
  const close = () => { if(customerDirty&&!window.confirm('Discard unsaved customer details?'))return;attempt.current?.abort(); onClose(); };
  const venture = reviewed.venture;
  const offer = reviewed.offer;
  const differences=sharedQuotation?commercialDifferences(sharedQuotation.snapshot,{...sharedQuotation.snapshot,plot,venture:{name:venture.name,location:venture.location,description:venture.description??''},offer,price:priceFor(plot,offer),paymentPlan:draft.paymentPlan?.selection}):[];
  const currentPrice=priceFor(plot,offer);
  const selectedPlan=draft.paymentPlan!.selection;
  const planWarning=selectionIssue(state,plot.ventureId,currentPrice,selectedPlan);
  const refreshPlan=()=>setDraft(d=>({...d,requestId:createRequestId(),paymentPlan:bookingPlan(planSelection(state,plot.ventureId,currentPrice,d.paymentPlan?.selection.kind==='selected'?d.paymentPlan.selection.plan.versionId:undefined))}));
  const preparedLoan = prepareBankAssistance({ ...draft, plot });
  const selectProfile = (id: ProfileId) => {
    if (!onProfile(id)) return;
    const profile = store.getSnapshot().data.profiles.find(p => p.id === id)!;
    setDraft(d => ({ ...d, profileId: id, customer: { name: profile.name, email: profile.email, mobile: profile.mobile } }));
    setErrors({}); setError('');
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (attempt.current || !customerReady) return;
    const validation = validateCustomer(draft.customer);
    setErrors(validation); setError('');
    const first = (Object.keys(validation) as (keyof Customer)[])[0];
    if (first) { inputs.current[first]?.focus(); return; }
    const controller = new AbortController(); attempt.current = controller; setBusy(true);
    try {
      const result = await simulateBooking(store, draft, { signal: controller.signal });
      const current = store.getSnapshot().data;
      if (controller.signal.aborted || attempt.current !== controller || current.generation !== draft.generation || current.profileId !== draft.profileId) return;
      if (result.error) {
        setError(result.error);
        if(result.quoteChanged) {
          const latest=current.catalog.plots.find(p=>p.id===plot.id)!;
          setReviewed({plot:structuredClone(latest),venture:structuredClone(current.catalog.ventures.find(v=>v.id===latest.ventureId)!),offer:structuredClone(offerForPlot(latest,current.catalog,current.purchases))});
          setDraft(d=>({...d,requestId:createRequestId(),quote:quoteFor(latest,current),contextEpoch:current.workspace.context.epoch,paymentPlan:bookingPlan(planSelection(current,latest.ventureId,priceFor(latest,offerForPlot(latest,current.catalog,current.purchases)),d.paymentPlan?.selection.kind==='selected'?d.paymentPlan.selection.plan.versionId:undefined))}));
        }
        // A definitive declined simulation is complete. An explicit customer
        // retry is a NEW attempt; retransmitting the old ID replays its failure.
        if (result.paymentFailed) setDraft(d => ({...d, requestId:createRequestId()}));
      }
      else if (result.purchase) onSuccess(result.purchase);
    } catch (err) {
      if (!controller.signal.aborted) setError(bookingMessage(err));
    } finally { if (!controller.signal.aborted) { attempt.current = null; setBusy(false); } }
  };
  return <Modal type="booking" onClose={close}>
    <div className="modal-header"><div><span className="eyebrow">A PLACE TO CALL YOUR OWN</span><h2 id="dialog-title">Book Plot {plotNumber(plot)}</h2><p>{venture.name} · {ventureLabel(venture)}</p></div><button className="icon-button" onClick={close} aria-label="Close booking"><Icon name="close" /></button></div>
    <p className="sr-only" role="status" aria-live="polite">{busy ? 'Confirming your demo booking. Please wait.' : ''}</p>
    <form id="booking-form" noValidate aria-busy={busy} onSubmit={event => { void submit(event); }}>
      <div className="modal-body">
        {salesContext&&<div className="notice warning"><div><strong>Enquiry {salesContext.enquiryId}{salesContext.quotationId?' · '+salesContext.quotationId:''}</strong><p>This booking uses current inventory and campaign terms.</p>{sharedQuotation&&<p>{differences.length>0?'Terms have changed since the shared quotation. Review the current details below before confirming.':'Current terms match the shared quotation.'} Saved indicative amount: {money(sharedQuotation.snapshot.price.total)}. Current sale amount: {money(priceFor(plot,offer).total)}. Saved rate: {money(sharedQuotation.snapshot.plot.rate)}/sq yd; current rate: {money(plot.rate)}/sq yd. Saved offer: {sharedQuotation.snapshot.offer.discountBasisPoints/100}%; current offer: {offer.discountBasisPoints/100}%.</p>}</div></div>}
        <BookingCustomer state={state} store={store} customer={draft.customer} onChange={customer=>{setDraft(d=>({...d,customer}));setErrors({});setError('');}} onProfile={selectProfile} onReady={setCustomerReady} onDirty={setCustomerDirty} errors={errors} inputs={inputs} disabled={busy} locked={!!salesContext}/>
        {differences.length>0&&<div className="quote-differences"><strong>Changes since the shared quotation</strong><ul>{differences.map(change=><li key={change}>{change}</li>)}</ul></div>}
        {plot.sitePlan&&<div className="plan-detail-note"><strong>Plan plot {plotNumber(plot)} · {plot.sitePlan.section}</strong><p>Photo-traced location and indicative facing. {plot.sourceRecord?'Price uses the supplied SUDA area. Payment is simulated.':'Area, dimensions and prices are sample booking inputs.'}</p></div>}
        {venture.description&&<p className="venture-description">{venture.description}</p>}
        <PlotFacts plot={plot} /><div className="booking-summary"><PriceBreakdown plot={plot} offer={offer} label="Accepted price" balance /><Exclusions /></div>
        <section className="booking-plan"><h3>Remaining-balance payment plan</h3>{sharedQuotation&&<p className="fineprint">Saved quotation plan: {planLabel(sharedQuotation.snapshot.paymentPlan)}. Current choice: {planLabel(selectedPlan)}.</p>}{planWarning&&<p className="notice warning">{planWarning} <button type="button" className="text-button" disabled={busy} onClick={refreshPlan}>Refresh payment plan choices</button></p>}<PlanChoice state={state} ventureId={plot.ventureId} price={currentPrice} selection={selectedPlan} disabled={busy} onChange={selection=>setDraft(d=>({...d,requestId:createRequestId(),paymentPlan:bookingPlan(selection)}))}/><PlanSummary selection={selectedPlan} dates={draft.paymentPlan!.dueDates} previewDate={draft.paymentPlan!.businessDate}/></section>
        <fieldset className="funding-options" disabled={busy}><legend>Funding</legend><div className="funding-choices">
          {(['self', 'bank'] as const).map(funding => <label key={funding} className={`radio-choice ${draft.funding === funding ? 'selected' : ''}`}><input name="funding" type="radio" checked={draft.funding === funding} onChange={() => setDraft(d => ({ ...d, funding }))} />{funding === 'self' ? 'Self-funded' : 'Bank assistance requested'}</label>)}
        </div>{draft.funding === 'bank' ? <><div className="bank-choices">{state.catalog.banks.map(bank => <label key={bank} className={`radio-choice ${draft.bank === bank ? 'selected' : ''}`}><input type="radio" name="bank" checked={draft.bank === bank} onChange={() => setDraft(d => ({ ...d, bank }))} />{bank}</label>)}</div><small>Fictional banks. Your details are reused; the request remains <b>Pending</b>.</small></> : <small>No bank request is created. Loan status: Not requested.</small>}</fieldset>
        {preparedLoan && <div className="loan-preview" aria-label="Prepared bank assistance request"><Icon name="bank" /><p><strong>Prepared for {preparedLoan.customer.name || 'this customer'} · Plot {plotNumber(plot)}</strong><span>{preparedLoan.bank} · {preparedLoan.status} after demo booking. Contact details reused from this form.</span></p></div>}
        {error && <div ref={errorNotice} tabIndex={-1} className="notice error booking-error" role="alert"><Icon name="warning" /><div><strong>{error.startsWith('Demo payment failed') ? 'Demo payment failed' : 'Booking not completed'}</strong><p>{error.startsWith('Demo payment failed') ? error.slice(21) : error}</p>{error.startsWith('Demo payment failed') && <p>You can retry with the same details.</p>}</div></div>}
        <div className="notice warning payment-notice"><Icon name="warning" /><span><strong>Simulated payment: {money(priceFor(plot, offer).booking)}.</strong> No real payment occurs.</span></div>
      </div>
      <footer className="modal-footer"><p className="booking-payment-hint">{money(priceFor(plot, offer).booking)} simulated · No real payment</p><button type="button" className="text-button" onClick={close}>Back to plot</button><button type="submit" className="button primary" disabled={busy||!customerReady}>{busy ? <><span className="spinner" />Confirming…</> : 'Confirm Demo Booking'}</button><small>{BRAND.credit}</small></footer>
    </form>
  </Modal>;
}
