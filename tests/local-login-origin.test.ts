import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localLoginRedirect } from '../scripts/local-login-origin.ts';

test('localhost login navigation uses the configured loopback origin', () => {
  assert.equal(localLoginRedirect('localhost:5183','GET','/portal'), 'http://127.0.0.1:5183/portal');
  assert.equal(localLoginRedirect('localhost:5183','HEAD','/portal/?next=local'), 'http://127.0.0.1:5183/portal/?next=local');
});
test('origin correction does not redirect API writes, demo storage or foreign hosts', () => {
  for (const [host,method,path] of [
    ['localhost:5183','POST','/portal'], ['localhost:5183','POST','/api/signin'],
    ['localhost:5183','GET','/'], ['localhost:5183','GET','//foreign.example/portal'],
    ['foreign.example','GET','/portal'], ['127.0.0.1:5183','GET','/portal'],
    ['localhost:5184','GET','/portal'], ['localhost:5183','GET','/portal-malicious'],
  ]) assert.equal(localLoginRedirect(host,method,path),null);
});
