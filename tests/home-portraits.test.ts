import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import { CUSTOMER_REVIEWS } from '../src/domain/customerReviews.ts';

test('Home has a local ambassador photo and a distinct portrait for each reviewer', async () => {
  const paths = ['/assets/land-power/brand-ambassador.webp', ...CUSTOMER_REVIEWS.map(review => review.portrait)];
  assert.equal(CUSTOMER_REVIEWS.length, 6);
  assert.equal(new Set(paths).size, paths.length);
  for (const path of paths) {
    assert.match(path, /^\/assets\/land-power\/[\w-]+\.webp$/);
    const photo = await sharp(await readFile(new URL('../public' + path, import.meta.url))).metadata();
    assert.equal(photo.format, 'webp', path);
    assert.ok(photo.width >= 200 && photo.height >= 200, path);
  }
});
