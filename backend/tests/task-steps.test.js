import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api, json } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

/** 30 tasks, ids 1..30, none with saved steps. */
async function seed() {
  await api(srv.base, '/api/load-sample-data');
}

test('GET /api/tasks/:id/steps returns an empty array when none are saved', async () => {
  await seed();

  const res = await api(srv.base, '/api/tasks/1/steps');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { task_id: 1, steps: [] });
});

test('POST /api/tasks/:id/steps saves steps', async () => {
  await seed();

  const res = await api(srv.base, '/api/tasks/1/steps', json('POST', { steps: ['One', 'Two', 'Three'] }));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { task_id: 1, steps: ['One', 'Two', 'Three'] });

  const get = await api(srv.base, '/api/tasks/1/steps');
  assert.deepEqual(get.body.steps, ['One', 'Two', 'Three']);
});

test('POST /api/tasks/:id/steps replaces previously saved steps', async () => {
  await seed();

  await api(srv.base, '/api/tasks/1/steps', json('POST', { steps: ['Old A', 'Old B'] }));
  const res = await api(srv.base, '/api/tasks/1/steps', json('POST', { steps: ['New only'] }));
  assert.deepEqual(res.body.steps, ['New only']);

  const get = await api(srv.base, '/api/tasks/1/steps');
  assert.deepEqual(get.body.steps, ['New only']);
});

test('PUT /api/tasks/:id/steps also replaces steps', async () => {
  await seed();

  const res = await api(srv.base, '/api/tasks/2/steps', json('PUT', { steps: ['Gather info', 'Write draft'] }));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { task_id: 2, steps: ['Gather info', 'Write draft'] });
});

test('steps are trimmed before saving', async () => {
  await seed();

  const res = await api(srv.base, '/api/tasks/3/steps', json('POST', { steps: ['  padded  '] }));
  assert.deepEqual(res.body.steps, ['padded']);
});

test('POST /api/tasks/:id/steps rejects a missing or empty steps array', async () => {
  await seed();

  const missing = await api(srv.base, '/api/tasks/1/steps', json('POST', {}));
  assert.equal(missing.status, 400);

  const empty = await api(srv.base, '/api/tasks/1/steps', json('POST', { steps: [] }));
  assert.equal(empty.status, 400);
});

test('POST /api/tasks/:id/steps rejects non-string or blank steps', async () => {
  await seed();

  const number = await api(srv.base, '/api/tasks/1/steps', json('POST', { steps: ['ok', 7] }));
  assert.equal(number.status, 400);

  const blank = await api(srv.base, '/api/tasks/1/steps', json('POST', { steps: ['ok', '   '] }));
  assert.equal(blank.status, 400);
});

test('steps endpoints return 404 for an unknown task', async () => {
  await seed();

  assert.equal((await api(srv.base, '/api/tasks/999999/steps')).status, 404);
  assert.equal((await api(srv.base, '/api/tasks/999999/steps', json('POST', { steps: ['x'] }))).status, 404);
  assert.equal((await api(srv.base, '/api/tasks/999999/steps', json('PUT', { steps: ['x'] }))).status, 404);
});

test('steps endpoints reject a non-numeric task id', async () => {
  assert.equal((await api(srv.base, '/api/tasks/abc/steps')).status, 400);
  assert.equal((await api(srv.base, '/api/tasks/abc/steps', json('POST', { steps: ['x'] }))).status, 400);
});

test('DELETE /api/tasks/:id/steps clears the saved steps', async () => {
  await seed();

  await api(srv.base, '/api/tasks/1/steps', json('POST', { steps: ['A', 'B'] }));

  const removed = await api(srv.base, '/api/tasks/1/steps', { method: 'DELETE' });
  assert.equal(removed.status, 204);

  const get = await api(srv.base, '/api/tasks/1/steps');
  assert.deepEqual(get.body, { task_id: 1, steps: [] });
});

test('DELETE /api/tasks/:id/steps succeeds when nothing was saved', async () => {
  await seed();

  const removed = await api(srv.base, '/api/tasks/1/steps', { method: 'DELETE' });
  assert.equal(removed.status, 204);
});

test('DELETE /api/tasks/:id/steps returns 404 for an unknown task', async () => {
  await seed();

  assert.equal((await api(srv.base, '/api/tasks/999999/steps', { method: 'DELETE' })).status, 404);
});

test('DELETE /api/tasks/:id/steps rejects a non-numeric id', async () => {
  assert.equal((await api(srv.base, '/api/tasks/abc/steps', { method: 'DELETE' })).status, 400);
});
