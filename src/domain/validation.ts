import type { Customer, CustomerErrors } from './types.ts';

export function validateCustomer(customer: Customer): CustomerErrors {
  const errors: CustomerErrors = {};
  if (customer.name.trim().length < 2) errors.name = 'Enter a full name with at least 2 characters.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim())) errors.email = 'Enter a valid email address.';
  const digits = customer.mobile.replace(/\D/g, '').length;
  if (!/^\+?[\d\s()-]+$/.test(customer.mobile.trim()) || digits < 10 || digits > 15) errors.mobile = 'Enter a valid demo mobile number (10–15 digits).';
  return errors;
}
