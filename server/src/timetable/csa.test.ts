import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scan } from './csa.js';
import type { Connection } from './timetable.js';

// Builds sorted connections from [run, from, to, dep, arr] tuples (times in minutes).
function conns(rows: [number, number, number, number, number][]): Connection[] {
  return rows
    .map(([run, depStation, arrStation, dep, arr], i) => ({ run, trip: run, from: i, depStation, arrStation, dep: dep * 60, arr: arr * 60 }))
    .sort((a, b) => a.dep - b.dep);
}

const opts = { transferSec: 5 * 60, maxSec: 24 * 3600 };

test('direct train', () => {
  const c = conns([[1, 1, 2, 60, 90], [1, 2, 3, 92, 120]]);
  const r = scan(c, [1], 0, opts);
  assert.equal(r.arrival.get(3), 120 * 60);
  const legs = r.journey(3)!;
  assert.equal(legs.length, 1);
  assert.equal(legs[0].board.depStation, 1);
  assert.equal(legs[0].alight.arrStation, 3);
});

test('staying on the train needs no transfer time', () => {
  const c = conns([[1, 1, 2, 60, 90], [1, 2, 3, 91, 120]]);
  assert.equal(scan(c, [1], 0, opts).arrival.get(3), 120 * 60);
});

test('a change needs the minimum transfer time', () => {
  // Train 2 leaves 2 minutes after train 1 arrives: too short. Train 3 leaves 10 minutes after.
  const c = conns([[1, 1, 2, 60, 90], [2, 2, 3, 92, 110], [3, 2, 3, 100, 130]]);
  const r = scan(c, [1], 0, opts);
  assert.equal(r.arrival.get(3), 130 * 60);
  assert.deepEqual(r.journey(3)!.map((l) => l.trip), [1, 3]);
});

test('trains before the start time are ignored', () => {
  const c = conns([[1, 1, 2, 30, 50], [2, 1, 2, 70, 100]]);
  assert.equal(scan(c, [1], 60 * 60, opts).arrival.get(2), 100 * 60);
});

test('maxSec limits the search', () => {
  const c = conns([[1, 1, 2, 60, 90], [2, 1, 3, 200, 230]]);
  const r = scan(c, [1], 0, { ...opts, maxSec: 120 * 60 });
  assert.ok(r.arrival.has(2));
  assert.ok(!r.arrival.has(3));
  assert.equal(r.journey(3), null);
});

test('picks the earliest arrival, not the first departure', () => {
  // Slow train leaves first; fast train leaves later and arrives earlier.
  const c = conns([[1, 1, 2, 60, 180], [2, 1, 2, 70, 120]]);
  const r = scan(c, [1], 0, opts);
  assert.equal(r.arrival.get(2), 120 * 60);
  assert.deepEqual(r.journey(2)!.map((l) => l.trip), [2]);
});
