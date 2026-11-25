import type { Customer, DemoBank, DemoLoanRequest, Funding, PendingBankAssistance, Plot, ProfileId } from './types.ts';

interface FundingDetails {
  funding: Funding;
  bank: DemoBank | null;
  profileId: ProfileId;
  customer: Customer;
  plot: Pick<Plot, 'id' | 'ventureId'>;
}

/** Prepared locally from the existing form; no bank call or saved request yet. */
export function prepareBankAssistance(details: FundingDetails): PendingBankAssistance | null {
  if (details.funding !== 'bank' || !details.bank) return null;
  return {
    profileId: details.profileId, customer: structuredClone(details.customer),
    ventureId: details.plot.ventureId, plotId: details.plot.id,
    bank: details.bank, status: 'Pending',
  };
}

/** Persist only as part of a successful booking's atomic write. */
export function createLoanRequest(details: FundingDetails, bookingId: string, createdAt: string): DemoLoanRequest | null {
  const prepared = prepareBankAssistance(details);
  return prepared ? { ...prepared, id: bookingId.replace('RT-D01-', 'LOAN-DEMO-'), bookingId, createdAt } : null;
}
