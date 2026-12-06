import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, api } from './helpers.js';

const srv = await startTestServer();
after(() => srv.close());

/** Every path the API exposes, with the methods it answers. */
const ROUTES = {
  '/api/health': ['get'],
  '/api/tasks': ['get', 'post'],
  '/api/tasks/pending': ['get'],
  '/api/tasks/in-progress': ['get'],
  '/api/tasks/completed': ['get'],
  '/api/tasks/{taskID}': ['get', 'put', 'patch', 'delete'],
  '/api/tasks/{taskID}/breakdown': ['post'],
  '/api/tasks/{taskID}/steps': ['get', 'post', 'put', 'delete'],
  '/api/load-sample-data': ['get'],
};

test('GET /api/openapi.json returns the OpenAPI spec', async () => {
  const res = await api(srv.base, '/api/openapi.json');
  assert.equal(res.status, 200);
  assert.match(res.body.openapi, /^3\./);
  assert.equal(res.body.info.title, 'Smart To-Do Assistant API');
});

test('the spec documents every route and method', async () => {
  const { body: spec } = await api(srv.base, '/api/openapi.json');

  for (const [path, methods] of Object.entries(ROUTES)) {
    const documented = spec.paths[path];
    assert.ok(documented, `spec is missing path ${path}`);

    for (const method of methods) {
      assert.ok(documented[method], `spec is missing ${method.toUpperCase()} ${path}`);
    }
  }
});

test('the spec has no undocumented routes', async () => {
  const { body: spec } = await api(srv.base, '/api/openapi.json');

  for (const path of Object.keys(spec.paths)) {
    assert.ok(ROUTES[path], `spec documents an unexpected path: ${path}`);
  }
});

test('the spec is valid enough for Swagger UI', async () => {
  const { body: spec } = await api(srv.base, '/api/openapi.json');

  assert.ok(spec.info.description);
  assert.ok(Array.isArray(spec.servers) && spec.servers.length > 0);
  assert.ok(spec.components?.schemas?.Task);
  assert.ok(spec.components?.schemas?.Steps);
  assert.ok(spec.components?.schemas?.Error);
});

test('GET /api/docs serves the Swagger UI page', async () => {
  const res = await api(srv.base, '/api/docs/');
  assert.equal(res.status, 200);
  assert.equal(typeof res.body, 'string');
});
