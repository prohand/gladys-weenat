// Start the integration (src/app.js) against the SDK's fake Gladys and a fake
// Weenat cloud. Call `stop()` at the end of every test: it disconnects, which
// stops the refresh timer.

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { CONFIG, FakeWeenat } from './fakeWeenat.js';

export async function startIntegration({
  config = CONFIG,
  devices = [],
  weenat = new FakeWeenat(),
} = {}) {
  const gladys = createFakeGladys({ config, devices });
  const { service } = registerHandlers(gladys, {
    createClient: weenat.factory(),
    now: () => weenat.now,
  });
  await gladys.connect();
  return { gladys, service, weenat, stop: () => gladys.disconnect() };
}
