const { describe, it, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const {
  app, request, createTestUser, createAdminUser, clearFirestore, clearAuth, authHeader,
} = require('./helpers');
const { db } = require('../src/config/firebaseAdmin');

const sources = () => db.collection('lawSources');

const seed = async () => {
  await sources().doc('law-active').set({
    title: 'Työaikalaki', category: 'Lait', type: 'law', active: true,
    content: 'Säännöllinen työaika on enintään 8 tuntia vuorokaudessa.', api_context: 'Työaika',
  });
  await sources().doc('law-draft').set({
    title: 'Luonnos', title_fi: 'Luonnos', title_en: 'Draft', category: 'Lait', type: 'law',
    active: false, status: 'draft', version: 1, content: 'Luonnosteksti', api_context: 'x',
  });
};

describe('/api/sources', () => {
  let user;
  let adminUser;

  before(async () => {
    await clearAuth();
    user = await createTestUser();
    adminUser = await createAdminUser();
  });

  beforeEach(async () => {
    await clearFirestore();
    await seed();
  });

  it('requires a token (401)', async () => {
    assert.equal((await request(app).get('/api/sources')).status, 401);
    assert.equal((await request(app).get('/api/sources/law-active')).status, 401);
  });

  it('is admin only (403)', async () => {
    assert.equal((await request(app).get('/api/sources').set(authHeader(user))).status, 403);
    assert.equal((await request(app).get('/api/sources/law-active').set(authHeader(user))).status, 403);
  });

  it('lists all sources including drafts, without content', async () => {
    const res = await request(app).get('/api/sources').set(authHeader(adminUser));
    assert.equal(res.status, 200);
    const ids = res.body.map((s) => s.id).sort();
    assert.deepEqual(ids, ['law-active', 'law-draft']);
    assert.ok(res.body.every((s) => s.content === undefined));
    const legacy = res.body.find((s) => s.id === 'law-active');
    assert.equal(legacy.status, 'active');
    assert.equal(legacy.title_fi, 'Työaikalaki');
    assert.equal(legacy.version, 0);
  });

  it('returns one source with content', async () => {
    const res = await request(app).get('/api/sources/law-draft').set(authHeader(adminUser));
    assert.equal(res.status, 200);
    assert.equal(res.body.content, 'Luonnosteksti');
    assert.equal(res.body.status, 'draft');
  });

  it('returns 404 for an unknown source', async () => {
    const res = await request(app).get('/api/sources/nope').set(authHeader(adminUser));
    assert.equal(res.status, 404);
    assert.ok(res.body.error);
  });
});
