import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { MESSAGES } from '../src/messages.js';
import { PLOT_OVERVIEW_WIDGET } from '../src/widgets.js';
import { CONFIG, HOUR, NOW } from './helpers/fakeWeenat.js';
import { startIntegration } from './helpers/setup.js';

const VIGNE = 'ext:test-integration:plot:101';

async function content(gladys, settings = {}) {
  const ack = await gladys.fake.widgetGet(PLOT_OVERVIEW_WIDGET, { settings, language: 'fr' });
  assert.equal(ack.success, true, ack.error);
  return ack.data.content;
}

test('the plot overview is rendered exactly as sent', async () => {
  const { gladys, stop } = await startIntegration();
  try {
    const widget = await content(gladys, { device: VIGNE });
    // [] = nothing the core would drop, truncate or trim to the content budget.
    assert.deepEqual(validateWidgetContent(widget), []);
    const types = widget.components.map((c) => c.type);
    assert.deepEqual(types, [
      'text',
      'value',
      'value',
      'value',
      'value',
      'chart',
      'status',
      'button',
    ]);
    assert.equal(widget.components[0].text, 'Vigne Nord');
    const chart = widget.components.find((c) => c.type === 'chart');
    assert.equal(chart.series[0].points.length, 24);
  } finally {
    await stop();
  }
});

test('the tiles show the cached values until the device is created in Gladys', async () => {
  const { gladys, stop } = await startIntegration();
  try {
    const tiles = (await content(gladys, { device: VIGNE })).components.filter(
      (c) => c.type === 'value',
    );
    assert.deepEqual(
      tiles.map((t) => [t.value, t.unit]),
      [
        [8, '°C'],
        [80, '%'],
        [0.8, 'mm'],
        [12, 'km/h'],
      ],
    );
  } finally {
    await stop();
  }
});

test('once created, the tiles are live and bound to the device features', async () => {
  const { gladys, stop } = await startIntegration({
    devices: [{ external_id: VIGNE, features: [{ external_id: `${VIGNE}:temperature` }] }],
  });
  try {
    const tiles = (await content(gladys, { device: VIGNE })).components.filter(
      (c) => c.type === 'value',
    );
    assert.equal(tiles[0].device_feature, `${VIGNE}:temperature`);
    const published = new Set(
      gladys.fake.discoveredDevices.flatMap((d) => d.features.map((f) => f.external_id)),
    );
    for (const tile of tiles) {
      assert.ok(published.has(tile.device_feature), `${tile.device_feature} is published`);
    }
  } finally {
    await stop();
  }
});

test('without a chosen plot, the widget shows the first one', async () => {
  const { gladys, stop } = await startIntegration();
  try {
    assert.equal((await content(gladys)).components[0].text, 'Vigne Nord');
  } finally {
    await stop();
  }
});

test('the status rows follow the station and the frost', async () => {
  const { gladys, weenat, stop } = await startIntegration();
  try {
    // 8 °C under a 9 °C threshold: the alert starts with the new config.
    await gladys.fake.configUpdated({ ...CONFIG, frost_threshold: 9 });
    assert.ok(gladys.fake.sceneEvents.some((e) => e.key === 'frost_alert'));
    // Then no measure for 7 hours (6 allowed).
    weenat.now = NOW + 7 * HOUR * 1000;
    const status = (await content(gladys, { device: VIGNE })).components.find(
      (c) => c.type === 'status',
    );
    assert.deepEqual(
      status.items.map((item) => [item.label.en, item.value.en, item.color]),
      [
        ['Last measure', '7 h ago', 'neutral'],
        ['Station', 'Offline', 'danger'],
        ['Frost', 'Frost alert', 'danger'],
      ],
    );
  } finally {
    await stop();
  }
});

test('without credentials, the widget says what to do', async () => {
  const { gladys, stop } = await startIntegration({ config: {} });
  try {
    const widget = await content(gladys);
    assert.deepEqual(validateWidgetContent(widget), []);
    assert.deepEqual(widget.components[0].text, MESSAGES.missingCredentials);
  } finally {
    await stop();
  }
});

test('the Refresh button reads Weenat again and answers with a toast', async () => {
  const { gladys, weenat, stop } = await startIntegration();
  try {
    const before = weenat.calls.length;
    const ack = await gladys.fake.widgetAction(
      PLOT_OVERVIEW_WIDGET,
      'refresh',
      {},
      { settings: {} },
    );
    assert.equal(ack.success, true);
    assert.equal(ack.data.message.en, '2 plot(s) refreshed.');
    assert.ok(weenat.calls.length > before);

    const unknown = await gladys.fake.widgetAction(
      PLOT_OVERVIEW_WIDGET,
      'explode',
      {},
      { settings: {} },
    );
    assert.equal(unknown.success, false);
  } finally {
    await stop();
  }
});
