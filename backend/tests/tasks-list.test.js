import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api, json } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

/** Loads the 30-task dataset, then moves task 1 to Completed and task 2 to In Progress. */
async function seedStatuses() {
  await api(srv.base, '/api/load-sample-data');
  await api(srv.base, '/api/tasks/1', json('PATCH', { status: 'Completed' }));
  await api(srv.base, '/api/tasks/2', json('PATCH', { status: 'In Progress' }));
}

test('GET /api/tasks returns every task', async () => {
  await seedStatuses();

  const res = await api(srv.base, '/api/tasks');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body));
  assert.equal(res.body.length, 30);
});

test('GET /api/tasks/pending returns only pending tasks', async () => {
  await seedStatuses();

  const res = await api(srv.base, '/api/tasks/pending');
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 28);
  assert.ok(res.body.every((t) => t.status === 'Pending'));
});

test('GET /api/tasks returns the documented fields', async () => {
  const { body: tasks } = await api(srv.base, '/api/tasks');
  const expected = [
    'task_id',
    'title',
    'description',
    'due_date',
    'duration',
    'importance',
    'status',
    'urgency',
  ];

  assert.deepEqual(Object.keys(tasks[0]).sort(), [...expected].sort());
});

test('GET /api/tasks/completed returns only completed tasks', async () => {
  await seedStatuses();

  const res = await api(srv.base, '/api/tasks/completed');
  assert.equal(res.body.length, 1);
  assert.deepEqual(res.body.map((t) => t.task_id), [1]);
});

test('GET /api/tasks/in-progress returns only in-progress tasks', async () => {
  await seedStatuses();

  const res = await api(srv.base, '/api/tasks/in-progress');
  assert.equal(res.body.length, 1);
  assert.equal(res.body[0].task_id, 2);
  assert.equal(res.body[0].status, 'In Progress');
});

test('GET /api/tasks adds a computed urgency between 1 and 5', async () => {
  const res = await api(srv.base, '/api/tasks');
  for (const task of res.body) {
    assert.ok(Number.isInteger(task.urgency), `urgency not an integer for ${task.task_id}`);
    assert.ok(task.urgency >= 1 && task.urgency <= 5);
  }
});

test('GET /api/tasks is sorted by urgency desc, then due_date asc, then importance desc', async () => {
  const { body: tasks } = await api(srv.base, '/api/tasks');

  for (let i = 1; i < tasks.length; i++) {
    const a = tasks[i - 1];
    const b = tasks[i];

    assert.ok(b.urgency <= a.urgency, `urgency went up at index ${i}`);

    if (b.urgency === a.urgency) {
      const ad = a.due_date ?? '9999-99-99';
      const bd = b.due_date ?? '9999-99-99';
      assert.ok(bd >= ad, `due_date not ascending at index ${i}`);

      if (bd === ad) {
        assert.ok(b.importance <= a.importance, `importance not descending at index ${i}`);
      }
    }
  }
});
