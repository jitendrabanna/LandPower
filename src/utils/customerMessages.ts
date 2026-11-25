/** Only deliberately written customer messages cross the UI error boundary. */
export const STORAGE_MESSAGES = {
  invalid: 'Saved demo data could not be read. Use Reset Demo to start again.',
  unavailable: 'Your browser cannot access saved demo data. Allow local storage, then reload this page.',
  write: 'Your browser could not save or verify demo data. Allow local storage or free some space, then retry this attempt. Check My Account before starting a new booking.',
  campaign: 'Saved campaign data could not be read. Existing data has been retained.',
  coverage: 'The saved sample campaign coverage cannot be mapped. Existing data has been retained.',
  discount: 'The saved sample discount cannot be mapped. Existing data has been retained.',
  sales: 'Saved sales data could not be read. Original data is retained. Restore a supported copy or explicitly Reset Demo.',
} as const;

export function storageMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (Object.values(STORAGE_MESSAGES).some(known => known === message)) return message;
  if (message === 'Saved demo catalog could not be read. Use Reset Demo to start again.' || message === 'Saved demo booking attempts could not be read. Use Reset Demo to start again.') return STORAGE_MESSAGES.invalid;
  return STORAGE_MESSAGES.unavailable;
}

export function bookingMessage(error: unknown): string {
  if (error instanceof Error && Object.values(STORAGE_MESSAGES).some(known => known === error.message)) return error.message;
  return 'We could not complete the demo booking. Please retry, or check My Account before starting again.';
}
