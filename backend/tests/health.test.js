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
