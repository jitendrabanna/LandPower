import test from 'node:test';
import assert from 'node:assert/strict';
import { createReviewRotation } from '../src/domain/reviewRotation.ts';

class Visibility extends EventTarget {
  hidden = false;
  change(hidden: boolean) { this.hidden = hidden; this.dispatchEvent(new Event('visibilitychange')); }
}

test('reviews start at the first record and advance in order at five-second boundaries, then wrap', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const visibility = new Visibility(), rotation = createReviewRotation(6);
  const stop = rotation.connect(visibility);
  assert.equal(rotation.getSnapshot().index, 0);
  for (const index of [1, 2, 3, 4, 5, 0]) {
    t.mock.timers.tick(4999);
    assert.equal(rotation.getSnapshot().index, (index + 5) % 6);
    t.mock.timers.tick(1);
    assert.equal(rotation.getSnapshot().index, index);
    assert.equal(rotation.getSnapshot().announcementIndex, null);
  }
  stop();
});

test('manual choice cancels the old deadline and gives the selected record a fresh interval', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const rotation = createReviewRotation(6), stop = rotation.connect(new Visibility());
  t.mock.timers.tick(3500);
  rotation.select(3);
  assert.equal(rotation.getSnapshot().index, 3);
  assert.equal(rotation.getSnapshot().announcementIndex, 3);
  t.mock.timers.tick(4999);
  assert.equal(rotation.getSnapshot().index, 3);
  t.mock.timers.tick(1);
  assert.equal(rotation.getSnapshot().index, 4);
  assert.equal(rotation.getSnapshot().announcementIndex, null);
  stop();
});

test('reselecting the active row or dot also restarts the deadline', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const rotation = createReviewRotation(6), stop = rotation.connect(new Visibility());
  for (let click = 0; click < 3; click++) {
    t.mock.timers.tick(4000);
    rotation.select(0);
    assert.equal(rotation.getSnapshot().index, 0);
  }
  t.mock.timers.tick(4999);
  assert.equal(rotation.getSnapshot().index, 0);
  t.mock.timers.tick(1);
  assert.equal(rotation.getSnapshot().index, 1);
  stop();
});

test('arrows wrap and rapid mixed actions always advance from the latest choice', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const rotation = createReviewRotation(6), stop = rotation.connect(new Visibility());
  t.mock.timers.tick(4000);
  rotation.previous();
  assert.equal(rotation.getSnapshot().index, 5);
  t.mock.timers.tick(4999);
  assert.equal(rotation.getSnapshot().index, 5);
  rotation.next();
  assert.equal(rotation.getSnapshot().index, 0);
  t.mock.timers.tick(4999);
  assert.equal(rotation.getSnapshot().index, 0);
  rotation.select(2); rotation.next(); rotation.previous(); rotation.select(5);
  assert.equal(rotation.getSnapshot().index, 5);
  t.mock.timers.tick(5000);
  assert.equal(rotation.getSnapshot().index, 0);
  t.mock.timers.tick(4999);
  assert.equal(rotation.getSnapshot().index, 0);
  stop();
});

test('hidden documents retain selection and resume with a fresh interval, without catch-up', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const visibility = new Visibility(), rotation = createReviewRotation(6), stop = rotation.connect(visibility);
  t.mock.timers.tick(4000);
  visibility.change(true);
  t.mock.timers.tick(60000);
  assert.equal(rotation.getSnapshot().index, 0);
  visibility.change(false);
  t.mock.timers.tick(4999);
  assert.equal(rotation.getSnapshot().index, 0);
  t.mock.timers.tick(1);
  assert.equal(rotation.getSnapshot().index, 1);
  stop();
});

test('initial hidden mount, cleanup and development reconnect never duplicate timers or listeners', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const visibility = new Visibility(); visibility.hidden = true;
  const add = t.mock.method(visibility, 'addEventListener'), remove = t.mock.method(visibility, 'removeEventListener');
  const rotation = createReviewRotation(6), stopFirst = rotation.connect(visibility);
  t.mock.timers.tick(20000);
  assert.equal(rotation.getSnapshot().index, 0);
  stopFirst();
  visibility.hidden = false;
  const stopSecond = rotation.connect(visibility);
  stopFirst(); // stale cleanup cannot disconnect the newer connection
  t.mock.timers.tick(5000);
  assert.equal(rotation.getSnapshot().index, 1);
  stopSecond();
  visibility.change(false); t.mock.timers.tick(30000);
  assert.equal(rotation.getSnapshot().index, 1);
  assert.equal(add.mock.callCount(), 2);
  assert.equal(remove.mock.callCount(), 2);
  const fresh = createReviewRotation(6), stopFresh = fresh.connect(visibility);
  assert.equal(fresh.getSnapshot().index, 0);
  t.mock.timers.tick(5000);
  assert.equal(fresh.getSnapshot().index, 1);
  stopFresh();
});

test('an already queued callback cannot overwrite manual selection, visibility reset or unmount', t => {
  const callbacks: Array<() => void> = [];
  t.mock.method(globalThis, 'setTimeout', (callback: () => void) => { callbacks.push(callback); return callbacks.length; });
  t.mock.method(globalThis, 'clearTimeout', () => {});
  const visibility = new Visibility(), rotation = createReviewRotation(6), stop = rotation.connect(visibility);
  const old = callbacks.at(-1)!;
  rotation.select(4); old();
  assert.equal(rotation.getSnapshot().index, 4);
  const priorVisibility = callbacks.at(-1)!;
  visibility.change(true); visibility.change(false); priorVisibility();
  assert.equal(rotation.getSnapshot().index, 4);
  const queuedBeforeUnmount = callbacks.at(-1)!;
  stop(); queuedBeforeUnmount();
  assert.equal(rotation.getSnapshot().index, 4);
});

test('subscriptions receive coherent selection snapshots and unsubscribe cleanly', () => {
  const rotation = createReviewRotation(6), snapshots: number[] = [];
  const off = rotation.subscribe(() => snapshots.push(rotation.getSnapshot().index));
  rotation.select(2); rotation.select(2); rotation.previous();
  assert.deepEqual(snapshots, [2, 2, 1]);
  off(); rotation.next(); rotation.select(-1); rotation.select(6);
  assert.deepEqual(snapshots, [2, 2, 1]);
  assert.equal(rotation.getSnapshot().index, 2);
});

test('a single published review stays selected without scheduling repeated updates', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const rotation = createReviewRotation(1);
  const stop = rotation.connect(new Visibility());
  const first = rotation.getSnapshot();
  t.mock.timers.tick(15000);
  assert.equal(rotation.getSnapshot(), first);
  stop();
});
