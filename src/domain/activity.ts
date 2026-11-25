import type { Funding, Purchase, PurchaseEvent, PurchaseEventKind } from './types.ts';
import { money } from '../utils/format.ts';

/** All D01 success records are committed together, so they share the commit time. */
export function bookingEvents(id: string, funding: Funding, occurredAt: string): PurchaseEvent[] {
  const kinds: PurchaseEventKind[] = ['booking-confirmed', 'payment-recorded', 'receipt-created', funding === 'bank' ? 'bank-requested' : 'self-funded'];
  return kinds.map((kind, index) => ({ id: `${id}:event-${index + 1}`, kind, occurredAt }));
}

export function activityLabel(event: PurchaseEvent, purchase: Purchase): string {
  switch (event.kind) {
    case 'booking-confirmed': return 'Booking confirmed';
    case 'payment-recorded': return `Demo payment recorded · ${money(purchase.price.booking)}`;
    case 'receipt-created': return `Demo receipt created · ${purchase.receiptId}`;
    case 'bank-requested': return `Bank assistance requested · ${purchase.bank} · Pending`;
    case 'self-funded': return 'Self-funded · No loan requested';
  }
}
