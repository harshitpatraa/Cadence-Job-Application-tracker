// Keeps docs/openapi.yaml honest: every route in the app is documented, and nothing documented is missing.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parse } from 'yaml';

Object.assign(process.env, {
  NODE_ENV: 'test',
  MONGO_URI: 'mongodb://127.0.0.1:1/never-connected',
  JWT_ACCESS_SECRET: 'docs-access-secret-0123456789',
  JWT_REFRESH_SECRET: 'docs-refresh-secret-0123456789',
});

const spec = parse(readFileSync(new URL('../../docs/openapi.yaml', import.meta.url), 'utf8'));
const { default: app } = await import('../src/app.js');

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

/** Walks Express 4's router stack and returns every route as "METHOD /full/path/{param}". */
function listRoutes(stack, prefix = '') {
  const routes = [];
  for (const layer of stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) {
        const path = (prefix + layer.route.path).replace(/:([A-Za-z]+)/g, '{$1}').replace(/\/$/, '') || '/';
        routes.push(`${method.toUpperCase()} ${path}`);
      }
    } else if (layer.name === 'router' && layer.handle.stack) {
      const mount = layer.regexp.source
        .replace(/^\^/, '')
        .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
        .replace(/\\\//g, '/');
      routes.push(...listRoutes(layer.handle.stack, prefix + mount));
    }
  }
  return routes;
}

const actual = new Set(listRoutes(app._router.stack));
const documented = new Set(
  Object.entries(spec.paths).flatMap(([path, item]) =>
    METHODS.filter((m) => item[m]).map((m) => `${m.toUpperCase()} /api${path}`)
  )
);

describe('OpenAPI document', () => {
  it('is valid OpenAPI 3 with the basics filled in', () => {
    assert.match(spec.openapi, /^3\./);
    assert.ok(spec.info.title && spec.info.version);
    for (const [path, item] of Object.entries(spec.paths)) {
      for (const method of METHODS.filter((m) => item[m])) {
        const op = item[method];
        assert.ok(op.summary, `${method} ${path} needs a summary`);
        assert.ok(op.responses && Object.keys(op.responses).length, `${method} ${path} needs responses`);
      }
    }
  });

  it('resolves every $ref', () => {
    const refs = [...JSON.stringify(spec).matchAll(/"\$ref":"#\/([^"]+)"/g)].map((m) => m[1].split('/'));
    assert.ok(refs.length > 10);
    for (const ref of refs) {
      const target = ref.reduce((node, key) => node?.[key], spec);
      assert.ok(target, `#/${ref.join('/')} does not exist`);
    }
  });

  it('finds the routes it is comparing', () => {
    assert.ok(actual.size >= 20, `only found ${actual.size} routes: ${[...actual].join(', ')}`);
  });

  it('documents every route in the app', () => {
    const missing = [...actual].filter((r) => !documented.has(r));
    assert.deepEqual(missing, [], `Add these to docs/openapi.yaml: ${missing.join(', ')}`);
  });

  it('does not document routes that no longer exist', () => {
    const stale = [...documented].filter((r) => !actual.has(r));
    assert.deepEqual(stale, [], `Remove these from docs/openapi.yaml: ${stale.join(', ')}`);
  });
});
