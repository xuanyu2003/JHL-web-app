const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeSource, validateSourceUpdate, MAX_SOURCE_CHARS, MAX_TITLE_CHARS,
} = require('../src/validation/sourceInput');

describe('normalizeSource', () => {
  it('fills in the new fields for a legacy document', () => {
    const s = normalizeSource('a1', { title: 'Työaikalaki', active: true, category: 'Lait' });
    assert.equal(s.title_fi, 'Työaikalaki');
    assert.equal(s.title_en, 'Työaikalaki');
    assert.equal(s.status, 'active');
    assert.equal(s.active, true);
    assert.equal(s.version, 0);
    assert.deepEqual(s.origin, { kind: 'seed' });
    assert.equal(s.updatedBy, null);
  });

  it('treats an inactive legacy document as a draft and an uploaded one as pdf', () => {
    const s = normalizeSource('a2', { title: 'x', active: false, fileUrl: '/uploads/x.pdf' });
    assert.equal(s.status, 'draft');
    assert.equal(s.origin.kind, 'pdf');
  });

  it('keeps the fields of a new document', () => {
    const s = normalizeSource('a3', {
      title: 'Fi', title_fi: 'Fi', title_en: 'En', status: 'draft', active: false, version: 3,
      origin: { kind: 'web', url: 'https://example.com' },
    });
    assert.equal(s.title_en, 'En');
    assert.equal(s.version, 3);
    assert.equal(s.origin.kind, 'web');
  });
});

describe('validateSourceUpdate', () => {
  const valid = { title_fi: ' Otsikko ', title_en: 'Title', status: 'active', version: 0 };

  it('accepts valid input, trims titles and drops unknown fields', () => {
    const { error, value } = validateSourceUpdate({ ...valid, type: 'tes_chunk', parent: 'x', content: 'teksti' });
    assert.equal(error, undefined);
    assert.equal(value.title_fi, 'Otsikko');
    assert.equal(value.content, 'teksti');
    assert.equal(value.type, undefined);
    assert.equal(value.parent, undefined);
  });

  it('content is optional', () => {
    const { value } = validateSourceUpdate(valid);
    assert.equal('content' in value, false);
  });

  it('rejects missing or too long titles, bad status and bad version', () => {
    for (const body of [
      { ...valid, title_fi: '' },
      { ...valid, title_en: undefined },
      { ...valid, title_fi: 'x'.repeat(MAX_TITLE_CHARS + 1) },
      { ...valid, status: 'deleted' },
      { ...valid, version: undefined },
      { ...valid, version: -1 },
      { ...valid, version: '1' },
      { ...valid, category: 42 },
      { ...valid, content: '' },
    ]) {
      assert.ok(validateSourceUpdate(body).error, JSON.stringify(body).slice(0, 80));
    }
  });

  it('flags too long content separately (413)', () => {
    const result = validateSourceUpdate({ ...valid, content: 'x'.repeat(MAX_SOURCE_CHARS + 1) });
    assert.ok(result.error);
    assert.equal(result.tooLarge, true);
  });
});
