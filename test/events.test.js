import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENE_TRIGGERS, evaluatePlot } from '../src/events.js';
import { NOW } from './helpers/fakeWeenat.js';

const config = { frost_threshold: 0, offline_after_hours: 6 };
const summary = (values, measuredAt = NOW) => ({ values, measuredAt });
const evaluate = (previous, values, { now = NOW, measuredAt = now } = {}) =>
  evaluatePlot(previous, {
    device: 'ext:test:plot:1',
    plot: 'Vigne',
    summary: summary(values, measuredAt),
    now,
    config,
  });

test('the first evaluation only records the situation', () => {
  const { state, events } = evaluate(undefined, { temperature: -3, rainfall_1h: 2 });
  assert.deepEqual(events, []);
  assert.deepEqual(state, { measuredAt: NOW, frost: true, raining: true, online: true });
});

test('a newer measure fires new_measurement with its values', () => {
  const { state } = evaluate(undefined, { temperature: 5 }, { now: NOW - 3600000 });
  const { events } = evaluate(state, { temperature: 6, humidity: 80, rainfall_1h: 0 });
  assert.deepEqual(events, [
    {
      key: SCENE_TRIGGERS.NEW_MEASUREMENT,
      data: {
        device: 'ext:test:plot:1',
        plot: 'Vigne',
        measured_at: new Date(NOW).toISOString(),
        temperature: 6,
        humidity: 80,
        rainfall_1h: 0,
        rainfall_24h: null,
        wind_speed: null,
      },
    },
  ]);
});

test('frost starts at the threshold and ends half a degree above it', () => {
  const hour = 3600000;
  let { state } = evaluate(undefined, { temperature: 2 }, { now: NOW });
  const step = (temperature, i) => {
    const result = evaluate(state, { temperature }, { now: NOW + i * hour });
    state = result.state;
    return result.events
      .filter((e) => e.key === SCENE_TRIGGERS.FROST_ALERT)
      .map((e) => e.data.status);
  };
  assert.deepEqual(step(0, 1), ['started']);
  assert.deepEqual(step(0.4, 2), [], 'still within the hysteresis');
  assert.deepEqual(step(-1, 3), [], 'no second alert while it lasts');
  assert.deepEqual(step(0.6, 4), ['ended']);
});

test('rain started / stopped follow the rain of the last hour', () => {
  let { state } = evaluate(undefined, { rainfall_1h: 0 });
  let { events } = evaluate(state, { rainfall_1h: 1.2 }, { now: NOW + 1, measuredAt: NOW });
  assert.deepEqual(
    events.map((e) => [e.key, e.data.status, e.data.rainfall_1h]),
    [[SCENE_TRIGGERS.RAIN_STATUS_CHANGED, 'started', 1.2]],
  );
  state = evaluate(state, { rainfall_1h: 1.2 }).state;
  ({ events } = evaluate(state, { rainfall_1h: 0 }, { now: NOW + 1, measuredAt: NOW }));
  assert.deepEqual(
    events.map((e) => e.data.status),
    ['stopped'],
  );
});

test('a station without a measure for the configured delay goes offline, then online', () => {
  const { state } = evaluate(undefined, { temperature: 5 });
  const later = NOW + 7 * 3600000;
  const offline = evaluate(state, { temperature: 5 }, { now: later, measuredAt: NOW });
  assert.deepEqual(
    offline.events.map((e) => [e.key, e.data.status]),
    [[SCENE_TRIGGERS.STATION_STATUS_CHANGED, 'offline']],
  );
  const back = evaluate(offline.state, { temperature: 5 }, { now: later, measuredAt: later });
  assert.deepEqual(
    back.events.map((e) => [e.key, e.data.status ?? null]),
    [
      [SCENE_TRIGGERS.NEW_MEASUREMENT, null],
      [SCENE_TRIGGERS.STATION_STATUS_CHANGED, 'online'],
    ],
  );
});

test('a missing measure keeps the previous state instead of firing', () => {
  const { state } = evaluate(undefined, { temperature: -2, rainfall_1h: 1 });
  const { events, state: next } = evaluate(state, {}, { now: NOW + 1, measuredAt: NOW });
  assert.deepEqual(events, []);
  assert.equal(next.frost, true);
  assert.equal(next.raining, true);
});
