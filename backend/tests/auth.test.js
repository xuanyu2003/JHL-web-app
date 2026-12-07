const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { app, request } = require('./helpers');

// Every route except /api/health must reject requests without a valid token.
const PROTECTED_ROUTES = [
  ['post', '/api/users'],
  ['get', '/api/users/some-uid'],
  ['delete', '/api/users/some-uid'],
  ['post', '/api/claude'],
  ['post', '/api/chats'],
  ['get', '/api/chats'],
  ['get', '/api/chats/some-chat'],
  ['put', '/api/chats/some-chat/messages'],
  ['put', '/api/chats/some-chat/title'],
  ['put', '/api/chats/some-chat/folder'],
  ['put', '/api/chats/some-chat/context'],
  ['delete', '/api/chats/some-chat'],
  ['post', '/api/folders'],
  ['get', '/api/folders'],
  ['put', '/api/folders/some-folder'],
  ['delete', '/api/folders/some-folder'],
  ['get', '/api/sources'],
  ['put', '/api/sources/x'],
  ['post', '/api/sources/pdf'],
  ['get', '/api/admin/top-laws'],
];

describe('authentication', () => {
  it('GET /api/health is public', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
  });

  for (const [method, path] of PROTECTED_ROUTES) {
    it(`${method.toUpperCase()} ${path} returns 401 without a token`, async () => {
      const res = await request(app)[method](path);
      assert.equal(res.status, 401);
      assert.ok(res.body.error, 'error message expected');
    });

    it(`${method.toUpperCase()} ${path} returns 401 with an invalid token`, async () => {
      const res = await request(app)[method](path).set('Authorization', 'Bearer not-a-real-token');
      assert.equal(res.status, 401);
    });
  }
});
