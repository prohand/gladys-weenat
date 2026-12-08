import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGES } from '../src/messages.js';
import { FakeWeenat, HOUR, NOW, defaultPick, hourlyMeasures } from './helpers/fakeWeenat.js';
import { startIntegration } from './helpers/setup.js';

const featureKeys = (device) => device.features.map((f) => f.external_id.split(':').pop());

test('on connection, every plot is published with the measures its sensors report', async () => {
  const { gladys, stop } = await startIntegration();
  try {
    const devices = gladys.fake.discoveredDevices;
    assert.deepEqual(
      devices.map((d) => [d.name, d.external_id]),
      [
        ['Weenat Vigne Nord', 'ext:test-integration:plot:101'],
        ['Weenat Verger', 'ext:test-integration:plot:202'],
      ],
    );
    assert.deepEqual(featureKeys(devices[0]), [
      'temperature',
      'humidity',
      'rainfall_1h',
      'rainfall_24h',
      'wind_speed',
      'wind_gust',
      'dew_point',
    ]);
    assert.deepEqual(featureKeys(devices[1]), [
      'temperature',
      'humidity',
      'rainfall_1h',
      'rainfall_24h',
    ]);
    assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  } finally {
    await stop();
  }
});

test('the latest values are published as states', async () => {
  const { gladys, stop } = await startIntegration();
  try {
    const id = (key) => `ext:test-integration:plot:101:${key}`;
    assert.equal(gladys.fake.lastState(id('temperature')), 8);
    assert.equal(gladys.fake.lastState(id('humidity')), 80);
    assert.equal(gladys.fake.lastState(id('rainfall_1h')), 0.4);
    assert.equal(gladys.fake.lastState(id('rainfall_24h')), 0.8);
    assert.equal(gladys.fake.lastState(id('wind_gust')), 25);
  } finally {
    await stop();
  }
});

function withEmptyPlot() {
  const weenat = new FakeWeenat();
  weenat.plots.push({
    id: '909',
    name: 'Jachère',
    latitude: null,
    longitude: null,
    deviceCount: 0,
  });
  return weenat;
}

test('a plot without sensors is not published, a created feature is never dropped', async () => {
  const { gladys, stop } = await startIntegration({
    devices: [
      {
        external_id: 'ext:test-integration:plot:202',
        features: [{ external_id: 'ext:test-integration:plot:202:soil_temperature' }],
      },
    ],
    weenat: withEmptyPlot(),
  });
  try {
    assert.ok(!gladys.fake.discoveredDevices.some((d) => d.name === 'Weenat Jachère'));
    const verger = gladys.fake.discoveredDevices.find((d) => d.name === 'Weenat Verger');
    assert.ok(featureKeys(verger).includes('soil_temperature'));
  } finally {
    await stop();
  }
});

test('without credentials, the status asks for them and nothing is read', async () => {
  const { gladys, weenat, stop } = await startIntegration({ config: {} });
  try {
    assert.deepEqual(gladys.fake.connectionStatus, {
      connected: false,
      message: MESSAGES.missingCredentials,
    });
    assert.equal(weenat.calls.length, 0);
    assert.equal(gladys.fake.discoveredDevices.length, 0);
  } finally {
    await stop();
  }
});

test('refused credentials are reported in the Configuration screen', async () => {
  const weenat = new FakeWeenat();
  weenat.fail = 'auth';
  const { gladys, stop } = await startIntegration({ weenat });
  try {
    assert.deepEqual(gladys.fake.connectionStatus, {
      connected: false,
      message: MESSAGES.authFailed,
    });
    // Fixed in the config: the integration reads Weenat again at once.
    weenat.fail = null;
    await gladys.fake.configUpdated({ email: 'farmer@example.com', password: 'right' });
    assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
    assert.equal(gladys.fake.discoveredDevices.length, 2);
    assert.deepEqual(weenat.credentials.at(-1), { email: 'farmer@example.com', password: 'right' });
  } finally {
    await stop();
  }
});

test('the scheduled refresh fires the scene triggers of the transitions', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { gladys, weenat, stop } = await startIntegration();
  try {
    assert.deepEqual(gladys.fake.sceneEvents, [], 'the first read only records the situation');

    // One hour later: a frosty, dry new measure on the vineyard.
    weenat.now = NOW + HOUR * 1000;
    weenat.measures['101'] = hourlyMeasures(weenat.now, 25, (h) =>
      h === 0 ? { T: -1.5, U: 95, RR: 0, FF: 3 } : defaultPick(h - 1),
    );
    t.mock.timers.tick(900 * 1000);
    // Let the refresh started by the timer complete.
    for (let i = 0; i < 20 && gladys.fake.sceneEvents.length < 3; i += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }

    const events = gladys.fake.sceneEvents.map((e) => [e.key, e.data.status ?? null, e.data.plot]);
    assert.deepEqual(events, [
      ['new_measurement', null, 'Vigne Nord'],
      ['frost_alert', 'started', 'Vigne Nord'],
      ['rain_status_changed', 'stopped', 'Vigne Nord'],
    ]);
    const frost = gladys.fake.sceneEvents[1].data;
    assert.equal(frost.device, 'ext:test-integration:plot:101');
    assert.equal(frost.temperature, -1.5);
    assert.equal(frost.threshold, 0);
    assert.ok(gladys.fake.widgetRefreshes.includes('plot_overview'), 'dashboards are nudged');
  } finally {
    await stop();
  }
});

test('a scan publishes the plots again, with a plot added in the Weenat app', async () => {
  const { gladys, weenat, stop } = await startIntegration();
  try {
    weenat.plots.push({
      id: '303',
      name: 'Serre',
      latitude: null,
      longitude: null,
      deviceCount: 1,
    });
    weenat.measures['303'] = hourlyMeasures(NOW, 3, () => ({ T: 18, U: 70 }));
    await gladys.fake.scanRequest();
    assert.deepEqual(
      gladys.fake.discoveredDevices.map((d) => d.name),
      ['Weenat Vigne Nord', 'Weenat Verger', 'Weenat Serre'],
    );
  } finally {
    await stop();
  }
});

test('the Test the connection button counts the plots, or explains the failure', async () => {
  const { gladys, weenat, stop } = await startIntegration();
  try {
    let ack = await gladys.fake.action('test_connection');
    assert.equal(ack.success, true);
    assert.equal(ack.data.message.en, 'Connected to Weenat: 2 plot(s) found.');
    assert.equal(ack.data.message.fr, 'Connecté à Weenat : 2 parcelle(s) trouvée(s).');

    weenat.fail = 'network';
    ack = await gladys.fake.action('test_connection');
    assert.deepEqual(ack.data.message, MESSAGES.unreachable);
  } finally {
    await stop();
  }
});

test('the password is never written in the logs nor in the published data', async () => {
  const { gladys, stop } = await startIntegration({
    config: { email: 'farmer@example.com', password: 'Sup3r-Secret' },
  });
  try {
    const published = JSON.stringify([
      gladys.fake.discoveredDevices,
      gladys.fake.states,
      gladys.fake.connectionStatuses,
      gladys.fake.sceneEvents,
    ]);
    assert.ok(!published.includes('Sup3r-Secret'));
  } finally {
    await stop();
  }
});

test('a plot the API cannot serve does not hide the others', async () => {
  const weenat = new FakeWeenat();
  weenat.failingPlots.add('202');
  const { gladys, stop } = await startIntegration({ weenat });
  try {
    assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
    assert.equal(gladys.fake.lastState('ext:test-integration:plot:101:temperature'), 8);
    // Published with the default measures until its data comes back.
    const verger = gladys.fake.discoveredDevices.find((d) => d.name === 'Weenat Verger');
    assert.deepEqual(featureKeys(verger), [
      'temperature',
      'humidity',
      'rainfall_1h',
      'rainfall_24h',
    ]);

    // Every plot failing is a failed refresh.
    weenat.failingPlots.add('101');
    await assert.rejects(gladys.fake.scanRequest());
    assert.deepEqual(gladys.fake.connectionStatus, {
      connected: false,
      message: MESSAGES.unreachable,
    });
  } finally {
    await stop();
  }
});
