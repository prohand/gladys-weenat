import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildPlotDevice, createdMeasureKeys, plotStates } from '../src/devices/index.js';
import { MEASURES } from '../src/measures.js';

const gladys = createFakeGladys();
const plot = { id: '101', name: 'Vigne Nord' };
const allKeys = MEASURES.map((measure) => measure.key);

test('the external ids come from the Weenat plot id, never from its name', () => {
  const device = buildPlotDevice(gladys, plot, ['temperature']);
  const renamed = buildPlotDevice(gladys, { ...plot, name: 'Vigne Sud' }, ['temperature']);
  assert.equal(device.external_id, 'ext:test-integration:plot:101');
  assert.equal(renamed.external_id, device.external_id);
  assert.equal(device.features[0].external_id, 'ext:test-integration:plot:101:temperature');
});

test('Gladys accepts a plot carrying every measure', async () => {
  // The fake checks the payload like the host API: external_id prefix, known
  // category/type/unit, and the NOT NULL columns of every feature.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices([buildPlotDevice(fresh, plot, allKeys)]);
  assert.equal(fresh.fake.discoveredDevices[0].features.length, MEASURES.length);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const device = buildPlotDevice(gladys, plot, allKeys);
  for (const feature of device.features) {
    const where = `${device.name} / ${feature.name}`;
    assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
    assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
    assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
    assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
    assert.equal(feature.read_only, true, `${where}: a measure is read-only`);
    assert.equal(feature.has_feedback, false, `${where}: has_feedback`);
  }
});

test('the plot devices are refreshed by the integration, not polled by Gladys', () => {
  const device = buildPlotDevice(gladys, plot, allKeys);
  assert.equal(device.should_poll, false);
  assert.equal(device.poll_frequency, undefined);
});

test('only the features of the device are published as states', () => {
  const summary = { values: { temperature: 12.5, humidity: 70, wind_speed: 4 } };
  assert.deepEqual(plotStates(gladys, '101', summary, ['temperature', 'humidity']), [
    { device_feature_external_id: 'ext:test-integration:plot:101:temperature', state: 12.5 },
    { device_feature_external_id: 'ext:test-integration:plot:101:humidity', state: 70 },
  ]);
});

test('createdMeasureKeys reads the measures of a device created in Gladys', () => {
  const device = buildPlotDevice(gladys, plot, ['temperature', 'leaf_wetness']);
  assert.deepEqual(createdMeasureKeys(device), ['temperature', 'leaf_wetness']);
  assert.deepEqual(createdMeasureKeys(undefined), []);
});
