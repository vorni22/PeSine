// Connection Scan Algorithm (earliest arrival).
// Connections must be sorted by departure time. A transfer between two trains at the same
// station needs at least transferSec; staying on the same train needs no transfer time.

import type { Connection } from './timetable.js';

export interface ScanOptions {
  transferSec: number;
  // Stop scanning connections that depart after this time.
  maxSec: number;
}

export interface Leg {
  run: number;
  trip: number;
  board: Connection;
  alight: Connection;
}

export interface ScanResult {
  start: number;
  // Earliest arrival time per reached station (sources included, at the start time).
  arrival: Map<number, number>;
  journey(target: number): Leg[] | null;
}

function firstAtOrAfter(conns: Connection[], sec: number): number {
  let lo = 0;
  let hi = conns.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (conns[mid].dep < sec) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function scan(conns: Connection[], sources: number[], start: number, opts: ScanOptions): ScanResult {
  const arrival = new Map<number, number>();
  const sourceSet = new Set(sources);
  for (const s of sources) arrival.set(s, start);

  // Connection index where we boarded each run, or undefined.
  const boardedAt = new Map<number, number>();
  // For each reached station: the connections where we boarded and left the last train.
  const pred = new Map<number, { board: number; alight: number }>();

  for (let i = firstAtOrAfter(conns, start); i < conns.length; i++) {
    const c = conns[i];
    if (c.dep > opts.maxSec) break;

    if (!boardedAt.has(c.run)) {
      const reached = arrival.get(c.depStation);
      if (reached === undefined) continue;
      const ready = sourceSet.has(c.depStation) ? start : reached + opts.transferSec;
      if (ready > c.dep) continue;
      boardedAt.set(c.run, i);
    }

    const best = arrival.get(c.arrStation);
    if (best === undefined || c.arr < best) {
      arrival.set(c.arrStation, c.arr);
      pred.set(c.arrStation, { board: boardedAt.get(c.run)!, alight: i });
    }
  }

  return {
    start,
    arrival,
    journey(target: number): Leg[] | null {
      if (!arrival.has(target)) return null;
      const legs: Leg[] = [];
      let station = target;
      while (!sourceSet.has(station)) {
        const p = pred.get(station);
        if (!p || legs.length > 50) return null;
        const board = conns[p.board];
        legs.unshift({ run: board.run, trip: board.trip, board, alight: conns[p.alight] });
        station = board.depStation;
      }
      return legs;
    },
  };
}
