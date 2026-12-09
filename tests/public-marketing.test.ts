import test from 'node:test';
import assert from 'node:assert/strict';
import { filterPublicDevelopments, isDemoHash, projectsHash, publicFiltersFromHash, PUBLIC_CONTACT, siteVisitWhatsApp } from '../src/domain/publicMarketing.ts';

test('published status filters and URL selections round trip without treating unknown metadata as matching', () => {
  for (const status of ['ongoing', 'upcoming', 'completed'] as const) {
    const filters = { type: '' as const, status };
    assert.deepEqual(publicFiltersFromHash(projectsHash(filters)), filters);
    assert.deepEqual(filterPublicDevelopments(filters).map(item => item.id), [status]);
  }
  assert.deepEqual(filterPublicDevelopments({ type: 'open-plots', status: '' }).map(item => item.id), ['ongoing']);
  assert.equal(filterPublicDevelopments({ type: 'open-plots', status: 'completed' }).length, 0);
  assert.equal(filterPublicDevelopments({ type: 'luxury-villas', status: '' }).length, 0);
  assert.equal(filterPublicDevelopments({ type: '', status: '' }).length, 3);
});

test('unknown and malicious filter parameters are discarded; reset produces the canonical public destination', () => {
  assert.deepEqual(publicFiltersFromHash('#projects?type=made-up&status=Available&customerId=private'), { type: '', status: '' });
  assert.deepEqual(publicFiltersFromHash('#projects?type=%3Cscript%3E&status=completed'), { type: '', status: 'completed' });
  assert.deepEqual(publicFiltersFromHash('#projects?type=open-plots&status=ongoing'), { type: 'open-plots', status: 'ongoing' });
  assert.equal(projectsHash({ type: '', status: '' }), '#projects');
});

test('all existing demo deep links retain the original application while public anchors stay public', () => {
  for (const hash of ['#explore', '#explore/available', '#account', '#receipt/old-id', '#workspace', '#campaigns', '#sales', '#enquiries', '#finance', '#documents', '#collections', '#registration', '#support', '#management', '#website-content', '#administration', '#bank-loans/enquiry/e1', '#quotation/e1/q1', '#handover-summary/b/c/s', '#document-summary/c/s', '#instalment-receipt/b/r']) assert.equal(isDemoHash(hash), true, hash);
  for (const hash of ['', '#home', '#projects', '#projects?status=ongoing', '#services/commercial', '#developments/ongoing', '#about', '#gallery', '#contact', '#accounting', '#salesforce']) assert.equal(isDemoHash(hash), false, hash);
});

test('site visit links use the approved mobile, preserve the draft and keep masked contacts display-only', () => {
  const link = new URL(siteVisitWhatsApp('Open Plots & Villas? #1'));
  assert.equal(link.origin, 'https://wa.me');
  assert.equal(link.pathname, '/919573166341');
  assert.equal(link.searchParams.get('text'), 'Hello Land Power, I would like to request a site visit for Open Plots & Villas? #1. Please share the available options.');
  assert.equal(PUBLIC_CONTACT.phone, '+91 9573166341');
  assert.equal(PUBLIC_CONTACT.telephone, 'tel:+919573166341');
  assert.equal(PUBLIC_CONTACT.landline, '0891-XXXXXXX');
  assert.equal(PUBLIC_CONTACT.email, 'info@XXXXXXXX.XX');
  assert.equal(PUBLIC_CONTACT.salesEmail, 'sales@XXXXXXXX.XX');
  assert.equal('officeTelephone' in PUBLIC_CONTACT, false);
});
