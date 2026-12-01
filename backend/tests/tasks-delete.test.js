import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api, json } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

test('DELETE /api/tasks/:id removes the task and returns 204', async () => {
  const created = await api(srv.base, '/api/tasks', json('POST', { title: 'Temporary' }));
  const id = created.body.task_id;

  const res = await api(srv.base, `/api/tasks/${id}`, { method: 'DELETE' });
  assert.equal(res.status, 204);

  const fetched = await api(srv.base, `/api/tasks/${id}`);
  assert.equal(fetched.status, 404);
});

test('DELETE /api/tasks/:id leaves other tasks alone', async () => {
  const keep = await api(srv.base, '/api/tasks', json('POST', { title: 'Keep me' }));
  const drop = await api(srv.base, '/api/tasks', json('POST', { title: 'Drop me' }));

  await api(srv.base, `/api/tasks/${drop.body.task_id}`, { method: 'DELETE' });

  const still = await api(srv.base, `/api/tasks/${keep.body.task_id}`);
  assert.equal(still.status, 200);
  assert.equal(still.body.title, 'Keep me');
});

test('DELETE /api/tasks/:id returns 404 for an unknown id', async () => {
  const res = await api(srv.base, '/api/tasks/99999', { method: 'DELETE' });
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'Task not found');
});
