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

describe('PUT /api/sources/:id', () => {
  let user;
  let adminUser;
  const valid = { title_fi: 'Työaikalaki (muokattu)', title_en: 'Working Hours Act', status: 'active', version: 0 };

  before(async () => {
    await clearAuth();
    user = await createTestUser();
    adminUser = await createAdminUser();
  });

  beforeEach(async () => {
    await clearFirestore();
    await seed();
  });

  const put = (id, body, who = adminUser) => request(app).put(`/api/sources/${id}`).set(authHeader(who)).send(body);

  it('requires a token (401) and admin (403)', async () => {
    assert.equal((await request(app).put('/api/sources/law-active').send(valid)).status, 401);
    assert.equal((await put('law-active', valid, user)).status, 403);
  });

  it('rejects invalid input (400)', async () => {
    for (const body of [
      { ...valid, title_fi: '' },
      { ...valid, title_en: 'x'.repeat(201) },
      { ...valid, status: 'deleted' },
      { title_fi: 'a', title_en: 'b', status: 'active' },
    ]) {
      const res = await put('law-active', body);
      assert.equal(res.status, 400, JSON.stringify(body).slice(0, 60));
      assert.ok(res.body.error);
    }
  });

  it('rejects too long content (413) without changing the document', async () => {
    const res = await put('law-active', { ...valid, content: 'ä'.repeat(100001) });
    assert.equal(res.status, 413);
    const doc = await sources().doc('law-active').get();
    assert.equal(doc.data().title, 'Työaikalaki');
  });

  it('returns 404 for an unknown source', async () => {
    assert.equal((await put('nope', valid)).status, 404);
  });

  it('saves the edit, bumps the version and records who edited', async () => {
    const res = await put('law-active', {
      ...valid, category: 'Työaika', content: 'Uusi teksti', type: 'tes_chunk', parent: 'hack',
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.version, 1);
    assert.equal(res.body.updatedBy.uid, adminUser.uid);

    const data = (await sources().doc('law-active').get()).data();
    assert.equal(data.content, 'Uusi teksti');
    assert.equal(data.title, valid.title_fi);
    assert.equal(data.title_en, 'Working Hours Act');
    assert.equal(data.category, 'Työaika');
    assert.equal(data.active, true);
    assert.equal(data.status, 'active');
    assert.equal(data.version, 1);
    assert.equal(data.type, 'law');
    assert.equal(data.parent, undefined);
    assert.ok(data.updatedAt);
  });

  it('keeps the old api_context when regenerating it fails', async () => {
    await put('law-active', { ...valid, content: 'Uusi teksti' });
    const data = (await sources().doc('law-active').get()).data();
    assert.equal(data.api_context, 'Työaika');
  });

  it('returns 409 for a stale version and does not overwrite', async () => {
    assert.equal((await put('law-active', { ...valid, content: 'Ensimmäinen' })).status, 200);
    const res = await put('law-active', { ...valid, content: 'Toinen' }); // still version 0
    assert.equal(res.status, 409);
    const data = (await sources().doc('law-active').get()).data();
    assert.equal(data.content, 'Ensimmäinen');
  });

  it('setting status to draft removes the source from the chat (active) set', async () => {
    assert.equal((await put('law-active', { ...valid, status: 'draft' })).status, 200);
    const active = await sources().where('active', '==', true).get();
    assert.equal(active.docs.some((d) => d.id === 'law-active'), false);
  });

  it('accepts content close to the limit with multi-byte characters', async () => {
    const res = await put('law-active', { ...valid, content: 'ä'.repeat(100000) });
    assert.equal(res.status, 200);
  });
});
