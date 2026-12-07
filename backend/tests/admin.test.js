const { describe, it, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const {
  app, request, createTestUser, createAdminUser, clearFirestore, clearAuth, authHeader,
} = require('./helpers');

const ADMIN_ROUTES = [
  ['post', '/api/law-sources/upload'],
  ['delete', '/api/law-sources/upload'],
  ['get', '/api/admin/top-laws'],
  ['get', '/api/sources'],
  ['put', '/api/sources/any-id'],
];

describe('admin role', () => {
  let user;
  let adminUser;

  before(async () => {
    await clearAuth();
    user = await createTestUser();
    adminUser = await createAdminUser();
  });

  beforeEach(async () => {
    await clearFirestore();
  });

  for (const [method, path] of ADMIN_ROUTES) {
    it(`${method.toUpperCase()} ${path} returns 403 for a normal user`, async () => {
      const res = await request(app)[method](path).set(authHeader(user));
      assert.equal(res.status, 403);
      assert.equal(res.body.error, 'Admin access required');
    });
  }

  it('lets an admin through to the admin routes', async () => {
    const res = await request(app).get('/api/admin/top-laws').set(authHeader(adminUser));
    assert.equal(res.status, 200);
  });

  it('lets an admin reach the delete endpoint (validation, not 403)', async () => {
    const res = await request(app).delete('/api/law-sources/upload').set(authHeader(adminUser)).send({});
    assert.notEqual(res.status, 403);
    assert.notEqual(res.status, 401);
  });

  it('a user cannot grant themselves admin through the profile API', async () => {
    await request(app).post('/api/users').set(authHeader(user)).send({ username: 'u', role: 'admin', admin: true });
    const res = await request(app).get('/api/admin/top-laws').set(authHeader(user));
    assert.equal(res.status, 403);
  });
});
