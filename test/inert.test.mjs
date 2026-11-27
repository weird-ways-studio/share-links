// Card C2: the inert Worker (plan ac2d3da0 v4, 2.9 step 2), which both Workers run until C7.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import inert, { INERT_BODY, INERT_HEADERS } from '../src/inert.mjs';

test('the inert Worker answers every method and path with the fixed 404 and header set', async () => {
  for (const [m, p] of [['GET', '/'], ['POST', '/a/x/?s=abc'], ['HEAD', '/admin'], ['PUT', '/a/b/v/1/x.js'], ['OPTIONS', '*']]) {
    const res = await inert.fetch(new Request(`https://inert.test${p === '*' ? '/' : p}`, { method: m, body: m === 'POST' || m === 'PUT' ? 'x' : undefined }), {}, {});
    assert.equal(res.status, 404, `${m} ${p}`);
    assert.equal(await res.text(), INERT_BODY);
    assert.deepEqual(Object.fromEntries(res.headers), INERT_HEADERS);
  }
});
