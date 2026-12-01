import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

test('GET /api/load-sample-data replaces the table with the dataset', async () => {
  const res = await api(srv.base, '/api/load-sample-data');
  assert.equal(res.status, 200);
  assert.equal(res.body.mode, 'replace');
  assert.equal(res.body.inserted, 30);
  assert.equal(res.body.totalTasks, 30);
});

test('GET /api/load-sample-data?mode=append adds rows', async () => {
  const res = await api(srv.base, '/api/load-sample-data?mode=append');
  assert.equal(res.status, 200);
  assert.equal(res.body.mode, 'append');
  assert.equal(res.body.totalTasks, 60);

  const tasks = await api(srv.base, '/api/tasks?status=all');
  assert.equal(tasks.body.length, 60);
});

test('GET /api/load-sample-data (replace) resets the table', async () => {
  const res = await api(srv.base, '/api/load-sample-data');
  assert.equal(res.body.totalTasks, 30);
});

test('GET /api/load-sample-data rejects an invalid mode', async () => {
  const res = await api(srv.base, '/api/load-sample-data?mode=bogus');
  assert.equal(res.status, 400);
  assert.match(res.body.error, /mode/);
});
