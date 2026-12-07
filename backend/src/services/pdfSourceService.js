// PDF upload -> draft source. The file itself is never written to disk (Cloud Run
// disk is not persistent); only the extracted text is stored in Firestore.
const { PDFParse } = require('pdf-parse');
const { db } = require('../config/firebaseAdmin');
const { regenerateApiContext } = require('./claudeService');
const { normalizeSource, MAX_SOURCE_CHARS } = require('../validation/sourceInput');
const { LAW_SOURCES_COLLECTION, SourceError } = require('./sourceService');

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MIN_TEXT_CHARS = 200; // less than this usually means a scanned (image only) PDF

// The client-sent MIME type can't be trusted: check the PDF signature in the file itself.
const PDF_SIGNATURE = Buffer.from('%PDF-');
const hasPdfSignature = (buffer) => buffer.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE);

// Keeps line breaks (section structure of laws) but drops extra spaces and blank lines.
const cleanText = (text) => text
  .replace(/\r\n?/g, '\n')
  .replace(/[ \t\f\v]+/g, ' ')
  .replace(/ *\n */g, '\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

const extractPdfText = async (buffer) => {
  const parser = new PDFParse({ data: buffer });
  try {
    const parsed = await parser.getText();
    if (typeof parsed === 'string') return parsed;
    if (parsed && typeof parsed.text === 'string') return parsed.text;
    if (parsed && Array.isArray(parsed.pages)) return parsed.pages.map((p) => p?.text || '').join('\n\n');
    return '';
  } finally {
    await parser.destroy();
  }
};

const createPdfDraft = async ({ buffer, fileName, meta, user }) => {
  if (!hasPdfSignature(buffer)) throw new SourceError(400, 'Only PDF files are allowed.');

  let text;
  try {
    text = cleanText(await extractPdfText(buffer));
  } catch (error) {
    console.error('PDF text extraction failed:', error.message);
    throw new SourceError(400, 'The PDF file could not be read.');
  }
  if (text.length < MIN_TEXT_CHARS) {
    throw new SourceError(422, 'No text found – the PDF is probably scanned');
  }
  if (text.length > MAX_SOURCE_CHARS) {
    throw new SourceError(413, `The PDF text is too long (max ${MAX_SOURCE_CHARS} characters)`);
  }

  const apiContext = await regenerateApiContext(text, meta.title_fi);
  const now = new Date().toISOString();
  const data = {
    title: meta.title_fi,
    title_fi: meta.title_fi,
    title_en: meta.title_en,
    category: meta.category || 'Muut asiakirjat',
    type: 'law',
    language: 'fi',
    content: text,
    api_context: apiContext || `Lähde: ${meta.title_fi}`,
    url: '',
    status: 'draft',
    active: false, // drafts are never used by the chat
    version: 1,
    origin: { kind: 'pdf', fileName },
    updatedAt: now,
    updatedBy: { uid: user.uid, email: user.email || null },
  };

  const ref = await db.collection(LAW_SOURCES_COLLECTION).add(data);
  return { ...normalizeSource(ref.id, data), content: data.content, api_context: data.api_context };
};

module.exports = { MAX_PDF_BYTES, MIN_TEXT_CHARS, hasPdfSignature, cleanText, createPdfDraft };
