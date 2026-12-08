// A fake Weenat cloud for the tests: no network. It mimics the answers of
// src/weenat.js (`listPlots`, `getMeasures`) and lets a test change the data
// or make a call fail between two refreshes.

import { WeenatApiError, WeenatAuthError } from '../../src/weenat.js';

export const NOW = Date.UTC(2026, 11, 8, 12, 0, 0);
export const HOUR = 3600;

/**
 * Hourly raw measures (the API format: UNIX seconds -> codes), ending at
 * `end` (ms). `pick(hoursAgo)` returns the values of one hour.
 */
export function hourlyMeasures(end, hours, pick) {
  const raw = {};
  const last = Math.floor(end / 1000 / HOUR) * HOUR;
  for (let h = hours - 1; h >= 0; h -= 1) {
    raw[String(last - h * HOUR)] = pick(h);
  }
  return raw;
}

export const defaultPick = (h) => ({
  T: 8 + (h % 5),
  U: 80,
  RR: h < 2 ? 0.4 : 0,
  FF: 12,
  FXY: 25,
  T_DEW: 4.2,
});

export class FakeWeenat {
  constructor() {
    this.plots = [
      { id: '101', name: 'Vigne Nord', latitude: 45.1, longitude: 4.8, deviceCount: 1 },
      { id: '202', name: 'Verger', latitude: 45.2, longitude: 4.9, deviceCount: 2 },
    ];
    this.now = NOW;
    this.measures = {
      101: hourlyMeasures(NOW, 25, defaultPick),
      202: hourlyMeasures(NOW, 25, () => ({ T: 10, U: 60, RR: 0 })),
    };
    this.fail = null; // 'auth' | 'network' | null
    this.failingPlots = new Set(); // plot ids whose measures fail
    this.calls = [];
    this.credentials = [];
  }

  // Factory passed to WeenatService({ createClient }).
  factory() {
    return (credentials) => {
      this.credentials.push(credentials);
      return this;
    };
  }

  check() {
    if (this.fail === 'auth') throw new WeenatAuthError();
    if (this.fail === 'network') throw new WeenatApiError('Weenat unreachable: ECONNREFUSED');
  }

  async listPlots() {
    this.calls.push(['listPlots']);
    this.check();
    return this.plots.map((plot) => ({ ...plot }));
  }

  async getMeasures(plotId, start, end) {
    this.calls.push(['getMeasures', plotId, start, end]);
    this.check();
    if (this.failingPlots.has(plotId)) {
      throw new WeenatApiError('Weenat request failed (HTTP 500)', 500);
    }
    return this.measures[plotId] ?? {};
  }
}

export const CONFIG = { email: 'farmer@example.com', password: 'secret' };
