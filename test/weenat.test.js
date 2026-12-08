import { test } from 'node:test';
import assert from 'node:assert/strict';
import { API_BASE_URL, WeenatApiError, WeenatAuthError, WeenatClient } from '../src/weenat.js';

// A fetch stand-in: answers from a list of handlers, records every call.
function fakeFetch(handlers) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url, init });
    const handler = handlers.shift();
    if (!handler) throw new Error(`unexpected request ${url}`);
    return handler(url, init);
  };
  return { fetch, calls };
}

const json = (status, body) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
});

test('logs in, then reads the plots with a JWT header', async () => {
  const { fetch, calls } = fakeFetch([
    () => json(200, { token: 'tok-1' }),
    () =>
      json(200, [
        { id: 7, name: ' Champ ', latitude: 45, longitude: 4, device_count: 2 },
        { id: 8, name: '', device_count: 0 },
      ]),
  ]);
  const client = new WeenatClient({ email: 'a@b.c', password: 'pw', fetch });
  const plots = await client.listPlots();

  assert.equal(calls[0].url, `${API_BASE_URL}/api-token-auth/`);
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].init.body), { email: 'a@b.c', password: 'pw' });
  assert.equal(calls[1].url, `${API_BASE_URL}/v2/access/plots/`);
  assert.equal(calls[1].init.headers.Authorization, 'JWT tok-1');
  assert.deepEqual(plots, [
    { id: '7', name: 'Champ', latitude: 45, longitude: 4, deviceCount: 2 },
    { id: '8', name: 'Plot 8', latitude: null, longitude: null, deviceCount: 0 },
  ]);
});

test('reads the measures of a plot between two UNIX timestamps', async () => {
  const { fetch, calls } = fakeFetch([
    () => json(200, { token: 'tok' }),
    () => json(200, { 1713362400: { T: 15.3 } }),
  ]);
  const client = new WeenatClient({ email: 'a@b.c', password: 'pw', fetch });
  const raw = await client.getMeasures('7', 1713358800.9, 1713362400);
  assert.deepEqual(raw, { 1713362400: { T: 15.3 } });
  const url = new URL(calls[1].url);
  assert.equal(url.pathname, '/api/v2/access/plots/7/measures/');
  assert.equal(url.searchParams.get('start'), '1713358800');
  assert.equal(url.searchParams.get('end'), '1713362400');
});

test('renews an expired token once', async () => {
  const { fetch, calls } = fakeFetch([
    () => json(200, { token: 'old' }),
    () => json(401, {}),
    () => json(200, { access: 'new' }),
    () => json(200, []),
  ]);
  const client = new WeenatClient({ email: 'a@b.c', password: 'pw', fetch });
  assert.deepEqual(await client.listPlots(), []);
  assert.equal(calls[3].init.headers.Authorization, 'JWT new');
});

test('refused credentials raise a WeenatAuthError', async () => {
  const { fetch } = fakeFetch([() => json(401, { code: 'no_active_account' })]);
  const client = new WeenatClient({ email: 'a@b.c', password: 'bad', fetch });
  await assert.rejects(client.listPlots(), WeenatAuthError);
});

test('a network failure or a server error raises a WeenatApiError', async () => {
  const down = new WeenatClient({
    email: 'a@b.c',
    password: 'pw',
    fetch: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  await assert.rejects(down.listPlots(), WeenatApiError);

  const { fetch } = fakeFetch([() => json(200, { token: 't' }), () => json(503, {})]);
  const failing = new WeenatClient({ email: 'a@b.c', password: 'pw', fetch });
  await assert.rejects(
    failing.listPlots(),
    (err) => err instanceof WeenatApiError && err.status === 503,
  );
});

test('an answer without a token is an error, never a silent success', async () => {
  const { fetch } = fakeFetch([() => json(200, {})]);
  const client = new WeenatClient({ email: 'a@b.c', password: 'pw', fetch });
  await assert.rejects(client.login(), WeenatApiError);
});
