import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

test('POST /api/tasks/:id/breakdown rejects a non-numeric id', async () => {
  const res = await api(srv.base, '/api/tasks/abc/breakdown', { method: 'POST' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Invalid task ID');
});

test('POST /api/tasks/:id/breakdown returns 404 for an unknown task', async () => {
  const res = await api(srv.base, '/api/tasks/99999/breakdown', { method: 'POST' });
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'Task not found');
});

test('POST /api/tasks/:id/breakdown returns a handled error when OPENAI_API_KEY is missing', async () => {
  await api(srv.base, '/api/load-sample-data');

  const res = await api(srv.base, '/api/tasks/1/breakdown', { method: 'POST' });

  if (process.env.OPENAI_API_KEY) {
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.steps));
  } else {
    assert.equal(res.status, 500);
    assert.match(res.body.error, /OpenAI/);
  }
});
