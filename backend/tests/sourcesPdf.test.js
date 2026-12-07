const { describe, it, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
  app, request, createTestUser, createAdminUser, clearFirestore, clearAuth, authHeader,
} = require('./helpers');
const { db } = require('../src/config/firebaseAdmin');
const { cleanText } = require('../src/services/pdfSourceService');

// Builds a minimal valid one-page PDF with one text line per entry (empty list = no text).
const buildPdf = (lines) => {
  const ops = lines.map((line, i) => `BT /F1 10 Tf 40 ${760 - i * 14} Td (${line}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => { pdf += `${String(o).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
};

const TEXT_LINES = [
  '1 Paragraph Saannollinen tyoaika',
  'Saannollinen tyoaika on enintaan kahdeksan tuntia vuorokaudessa ja 40 tuntia viikossa.',
  '2 Paragraph Lepoajat',
  'Tyontekijalle on annettava vahintaan tunnin pituinen lepoaika, jos tyoaika ylittaa kuusi tuntia.',
  'Lepoajan aikana tyontekija saa poistua tyopaikalta.',
];

const uploadsDir = path.join(__dirname, '../uploads');
const listUploads = () => (fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : []);

describe('POST /api/sources/pdf', () => {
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

  const upload = (buffer, opts = {}, who = adminUser) => {
    const req = request(app).post('/api/sources/pdf').set(authHeader(who));
    if (opts.title_fi) req.field('title_fi', opts.title_fi);
    return req.attach('file', buffer, { filename: opts.filename || 'tyoaikalaki.pdf', contentType: 'application/pdf' });
  };

  it('requires a token (401) and admin (403)', async () => {
    const res = await request(app).post('/api/sources/pdf')
      .attach('file', buildPdf(TEXT_LINES), { filename: 'a.pdf', contentType: 'application/pdf' });
    assert.equal(res.status, 401);
    assert.equal((await upload(buildPdf(TEXT_LINES), {}, user)).status, 403);
  });

  it('rejects a non-PDF file disguised as application/pdf (400)', async () => {
    const res = await upload(Buffer.from('<html><script>alert(1)</script></html>'), { filename: 'evil.pdf' });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  it('rejects a request without a file (400)', async () => {
    const res = await request(app).post('/api/sources/pdf').set(authHeader(adminUser));
    assert.equal(res.status, 400);
  });

  it('rejects a file over 10 MB (413)', async () => {
    const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(10 * 1024 * 1024 + 1, 0x20)]);
    const res = await upload(big);
    assert.equal(res.status, 413);
  });

  it('rejects a PDF without text as scanned (422)', async () => {
    const res = await upload(buildPdf([]));
    assert.equal(res.status, 422);
    assert.match(res.body.error, /scanned/);
  });

  it('stores a text PDF as a draft that the chat does not use, without writing files', async () => {
    const before = listUploads();
    const res = await upload(buildPdf(TEXT_LINES), { title_fi: 'Työaikalaki' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.status, 'draft');
    assert.equal(res.body.active, false);
    assert.equal(res.body.version, 1);
    assert.equal(res.body.origin.kind, 'pdf');
    assert.equal(res.body.origin.fileName, 'tyoaikalaki.pdf');
    assert.equal(res.body.title_fi, 'Työaikalaki');
    assert.equal(res.body.updatedBy.uid, adminUser.uid);
    assert.match(res.body.content, /kahdeksan tuntia/);
    assert.ok(res.body.content.includes('\n'), 'line breaks are kept');

    const active = await db.collection('lawSources').where('active', '==', true).get();
    assert.equal(active.size, 0);
    assert.deepEqual(listUploads(), before);
  });

  it('defaults the title to the file name', async () => {
    const res = await upload(buildPdf(TEXT_LINES), { filename: 'Vuosilomalaki.pdf' });
    assert.equal(res.status, 201);
    assert.equal(res.body.title_fi, 'Vuosilomalaki');
    assert.equal(res.body.title_en, 'Vuosilomalaki');
  });

  it('no longer serves files from /uploads', async () => {
    assert.equal((await request(app).get('/uploads/x.pdf')).status, 404);
  });
});

describe('cleanText', () => {
  it('keeps line breaks but collapses spaces and blank lines', () => {
    assert.equal(cleanText('1 §  Otsikko \r\n\r\n\r\n\r\nTeksti\t on   tässä\n'), '1 § Otsikko\n\nTeksti on tässä');
  });
});
