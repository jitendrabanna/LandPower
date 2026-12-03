// Only the login page uses the canonical development origin. Existing demo
// storage on localhost is left alone; POST origins are still checked by the API.
export function localLoginRedirect(host: string | undefined, method: string | undefined, requestUrl: string | undefined): string | null {
  if (host?.toLowerCase() !== 'localhost:5183' || !['GET', 'HEAD'].includes(method || '')) return null;
  const path = (requestUrl || '').split('?')[0];
  if (path !== '/portal' && path !== '/portal/') return null;
  return 'http://127.0.0.1:5183' + requestUrl;
}
