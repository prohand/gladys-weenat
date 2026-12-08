import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEASURES, parseMeasures, summarize } from '../src/measures.js';
import { NOW, hourlyMeasures } from './helpers/fakeWeenat.js';

test('feature keys are unique (they are part of the external ids)', () => {
  const keys = MEASURES.map((measure) => measure.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('parseMeasures sorts the entries and keeps the finite numbers only', () => {
  const series = parseMeasures({
    1713366000: { T: 16, U: null, RR: 'n/a' },
    1713362400: { T: 15.3, U: 54 },
    1713369600000: { T: 17 }, // milliseconds
    'not-a-date': { T: 1 },
    1713373200: { U: null }, // nothing usable
  });
  assert.deepEqual(series, [
    { timestamp: 1713362400, values: { T: 15.3, U: 54 } },
    { timestamp: 1713366000, values: { T: 16 } },
    { timestamp: 1713369600, values: { T: 17 } },
  ]);
});

test('summarize keeps the latest value of each measure and sums the rain', () => {
  const raw = hourlyMeasures(NOW, 25, (h) => ({
    T: 20 - h,
    RR: 1,
    ...(h === 0 ? {} : { U: 70 + h }), // humidity missing on the last hour
  }));
  const summary = summarize(parseMeasures(raw));
  assert.equal(summary.measuredAt, NOW);
  assert.equal(summary.values.temperature, 20);
  assert.equal(summary.values.humidity, 71, 'the latest reported value');
  assert.equal(summary.values.rainfall_1h, 1);
  assert.equal(summary.values.rainfall_24h, 24, '24 hourly periods, not 25');
  assert.equal(summary.values.wind_speed, undefined, 'no wind sensor, no value');
  assert.equal(summary.temperatureCurve.length, 24);
  assert.deepEqual(summary.temperatureCurve.at(-1), { t: new Date(NOW).toISOString(), v: 20 });
});

test('summarize of an empty series has no measure', () => {
  assert.deepEqual(summarize([]), { measuredAt: null, values: {}, temperatureCurve: [] });
});
