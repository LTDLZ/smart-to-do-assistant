import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

test('GET /api/health returns 200 and status ok', async () => {
  const res = await api(srv.base, '/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: 'ok' });
});

test('an unknown route returns a JSON 404', async () => {
  const res = await api(srv.base, '/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(typeof res.body.error, 'string');
});
