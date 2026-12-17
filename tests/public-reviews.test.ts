import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTENT_LINKS, publicContentRoute, publicPageHash } from '../src/domain/publicContent.ts';
import { safeSourceRoute } from '../src/domain/siteVisitRequest.ts';

test('former testimonial bookmarks resolve to Home reviews without an editorial page', () => {
  for (const hash of ['#testimonials', '#testimonials?source=old', '#reviews']) {
    assert.equal(publicContentRoute(hash), null);
    assert.equal(publicPageHash(hash, true), '#reviews');
    assert.equal(publicPageHash(hash, false), '#home');
  }
  assert.ok(!Object.values<string>(CONTENT_LINKS).includes('#testimonials'));
});

test('review navigation leaves other public, unknown and employee fragments alone', () => {
  for (const hash of ['', '#home', '#company', '#company/leadership', '#projects/palm-springs',
    '#testimonials/', '#testimonials/person', '#Testimonials', '#sales', '#contact?next=#testimonials']) {
    assert.equal(publicPageHash(hash, true), hash);
    assert.equal(publicPageHash(hash, false), hash);
  }
  assert.equal(publicContentRoute('#company/leadership')?.kind, 'company');
});

test('existing request history and new review enquiries retain their source route', () => {
  for (const source of ['/#reviews', '/#testimonials']) assert.equal(safeSourceRoute(source), source);
});
