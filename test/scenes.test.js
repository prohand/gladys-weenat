import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FakeWeenat, HOUR, NOW, hourlyMeasures } from './helpers/fakeWeenat.js';
import { startIntegration } from './helpers/setup.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const outputsOf = (key) =>
  manifest.scene_actions.find((action) => action.key === key).outputs.map((o) => o.key);

test('refresh reads every plot and returns the declared outputs', async () => {
  const { gladys, weenat, stop } = await startIntegration();
  try {
    weenat.now = NOW + HOUR * 1000;
    weenat.measures['202'] = hourlyMeasures(weenat.now, 25, () => ({ T: 11, U: 61, RR: 0 }));
    const ack = await gladys.fake.sceneAction('refresh');
    assert.equal(ack.success, true);
    assert.deepEqual(ack.data.outputs, { plots: 2, updated: 1 });
    assert.deepEqual(Object.keys(ack.data.outputs), outputsOf('refresh'));
    assert.equal(gladys.fake.lastState('ext:test-integration:plot:202:temperature'), 11);
  } finally {
    await stop();
  }
});

test('refresh never fires a scene event itself (no loop through a scene)', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { gladys, weenat, stop } = await startIntegration();
  try {
    weenat.now = NOW + HOUR * 1000;
    weenat.measures['202'] = hourlyMeasures(weenat.now, 25, () => ({ T: 11, U: 61, RR: 0 }));
    await gladys.fake.sceneAction('refresh');
    assert.deepEqual(gladys.fake.sceneEvents, []);

    // The next scheduled refresh reports what the action revealed.
    t.mock.timers.tick(900 * 1000);
    for (let i = 0; i < 20 && gladys.fake.sceneEvents.length === 0; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.deepEqual(
      gladys.fake.sceneEvents.map((e) => [e.key, e.data.plot]),
      [['new_measurement', 'Verger']],
    );
  } finally {
    await stop();
  }
});

test('get_measurements returns the latest measures of the chosen plot', async () => {
  const { gladys, stop } = await startIntegration();
  try {
    const ack = await gladys.fake.sceneAction('get_measurements', {
      device: 'ext:test-integration:plot:101',
    });
    assert.equal(ack.success, true);
    assert.deepEqual(ack.data.outputs, {
      plot: 'Vigne Nord',
      temperature: 8,
      humidity: 80,
      rainfall_1h: 0.4,
      rainfall_24h: 0.8,
      wind_speed: 12,
      measured_at: new Date(NOW).toISOString(),
      online: true,
    });
    assert.deepEqual(Object.keys(ack.data.outputs), outputsOf('get_measurements'));
  } finally {
    await stop();
  }
});

test('get_measurements fails the action for an unknown plot', async () => {
  const { gladys, stop } = await startIntegration({ weenat: new FakeWeenat() });
  try {
    const ack = await gladys.fake.sceneAction('get_measurements', {
      device: 'ext:test-integration:plot:999',
    });
    assert.equal(ack.success, false);
    assert.match(ack.error, /Unknown Weenat plot/);
  } finally {
    await stop();
  }
});
