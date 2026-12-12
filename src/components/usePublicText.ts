import { useCallback } from 'react';
import { useHeaderLocale } from './useHeaderLocale.ts';
import { publicText } from '../domain/publicLocale.ts';
import type { MessageValues } from '../locales/types.ts';

/** Extends the I2-01 preference; no second provider, cache, route or form identity. */
export function usePublicText() {
  const [locale] = useHeaderLocale();
  return useCallback((source: string, values?: MessageValues) => publicText(locale, source, values), [locale]);
}
