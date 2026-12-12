/** One module load shared by every activation path. Failed loads can be retried;
 * successful modules stay mounted/cached independently of visibility and locale. */
export function demand<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return () => pending ??= load().catch(error => { pending = undefined; throw error; });
}

export function failedModuleUrl(error: unknown, origin: string): string | undefined {
  if (!(error instanceof Error)) return;
  const found = error.message.match(/https?:\/\/[^\s"'<>]+/);
  if (!found) return;
  try {
    const url = new URL(found[0]);
    if (url.origin !== origin || !/^\/(?:assets\/[\w-]+\.js|src\/[\w/.-]+\.(?:ts|tsx))$/.test(url.pathname) || url.username || url.password) return;
    url.searchParams.delete('lp-retry'); url.hash = '';
    return url.href;
  } catch { return; }
}

/** Browsers cache rejected module fetches. A deliberate retry gets a new URL for
 * that same first-party compiled module; never a reload or a repeated mutation. */
export function componentModule<T>(value: T, exportName: keyof T): T {
  if (!value || typeof value[exportName] !== 'function') throw new Error('The requested view module is unavailable.');
  return value;
}

export function demandModule<T>(load: () => Promise<T>, exportName: keyof T) {
  let failed: string | undefined, retry = 0;
  return demand(async () => {
    try {
      const url = failed ? new URL(failed) : null;
      if (url) url.searchParams.set('lp-retry', String(++retry));
      const value = url ? await import(/* @vite-ignore */ url.href) as T : await load();
      // A browser error may name a dependency rather than the entry module.
      // Never render that dependency as the requested view after a retry.
      componentModule(value, exportName);
      failed = undefined;
      return value;
    } catch (error) {
      failed = failedModuleUrl(error, window.location.origin);
      throw error;
    }
  });
}
