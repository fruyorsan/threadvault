import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PolarLicenseError,
  createPolarLicenseClient,
  createChromeStorageAdapter,
} from '../extension/src/core/polar-license.js';

function createFakeChromeStorageArea() {
  const store = {};
  return {
    get: (keys, cb) => {
      const out = {};
      for (const k of keys) {
        if (Object.prototype.hasOwnProperty.call(store, k)) out[k] = store[k];
      }
      cb(out);
    },
    set: (items, cb) => {
      Object.assign(store, items);
      cb();
    },
    remove: (keys, cb) => {
      for (const k of keys) delete store[k];
      cb();
    },
  };
}

function mockRes(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    text: async () => (body === null ? '' : JSON.stringify(body)),
  };
}

test('activate and deactivate work cleanly with chrome.storage adapter', async () => {
  const chromeArea = createFakeChromeStorageArea();
  const storage = createChromeStorageAdapter(chromeArea);
  const calls = [];

  const client = createPolarLicenseClient({
    organizationId: 'org-tv-1',
    storage,
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      if (url.endsWith('/activate')) return mockRes(200, { id: 'act_tv_1' });
      return mockRes(204, null);
    },
  });

  const activated = await client.activate({ key: 'TVPRO-111', label: 'Chrome' });
  assert.equal(activated.valid, true);
  assert.equal(activated.activationId, 'act_tv_1');
  assert.equal((await client.getCachedState()).key, 'TVPRO-111');

  await client.deactivate();
  assert.equal(await client.getCachedState(), null);
  assert.equal(calls.length, 2);
});

test('validate falls back to offline grace within window and rejects after expiry', async () => {
  let clock = 10_000;
  let online = true;
  const storage = createChromeStorageAdapter(createFakeChromeStorageArea());

  const client = createPolarLicenseClient({
    organizationId: 'org-tv-2',
    offlineGraceDays: 7,
    storage,
    now: () => clock,
    fetchImpl: async () => {
      if (!online) throw new TypeError('offline');
      return mockRes(200, { status: 'granted' });
    },
  });

  await client.activate({ key: 'TVPRO-OFF' });
  online = false;

  clock += 3 * 24 * 60 * 60 * 1000;
  const graceOk = await client.validate();
  assert.equal(graceOk.valid, true);
  assert.equal(graceOk.offline, true);

  clock += 5 * 24 * 60 * 60 * 1000;
  await assert.rejects(
    () => client.validate(),
    (err) => err instanceof PolarLicenseError && err.code === 'NETWORK_ERROR'
  );
});

test('maps 403/404/429 and supports sandbox URL', async () => {
  let seenUrl = '';
  const mk = (status, headers) =>
    createPolarLicenseClient({
      organizationId: 'org-tv-3',
      sandbox: true,
      fetchImpl: async (url) => {
        seenUrl = url;
        return mockRes(status, { detail: 'err' }, headers);
      },
    });

  await assert.rejects(
    () => mk(403).activate({ key: 'K' }),
    (err) => err.code === 'ACTIVATION_LIMIT_REACHED'
  );
  assert.match(seenUrl, /^https:\/\/sandbox-api\.polar\.sh\//);

  await assert.rejects(
    () => mk(404).validate({ key: 'BAD' }),
    (err) => err.code === 'INVALID_KEY'
  );

  await assert.rejects(
    () => mk(429, { 'retry-after': '5' }).validate({ key: 'K' }),
    (err) => err.code === 'RATE_LIMITED' && err.retryAfter === 5
  );
});
