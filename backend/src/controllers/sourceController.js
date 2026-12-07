const path = require('path');
const multer = require('multer');
const { sendServerError } = require('../utils/sendServerError');
const { listSources, getSource, updateSource, SourceError } = require('../services/sourceService');
const { createPdfDraft, MAX_PDF_BYTES } = require('../services/pdfSourceService');
const { validateSourceUpdate, validateSourceMeta, MAX_TITLE_CHARS } = require('../validation/sourceInput');

const listSourcesController = async (req, res) => {
  try {
    res.json(await listSources());
  } catch (error) {
    sendServerError(res, error, 'listSources failed');
  }
};

const getSourceController = async (req, res) => {
  try {
    const source = await getSource(req.params.id);
    if (!source) return res.status(404).json({ error: 'Source not found' });
    res.json(source);
  } catch (error) {
    sendServerError(res, error, 'getSource failed');
  }
};

const updateSourceController = async (req, res) => {
  const { error, tooLarge, value } = validateSourceUpdate(req.body);
  if (error) return res.status(tooLarge ? 413 : 400).json({ error });
  try {
    const source = await updateSource(req.params.id, value, req.user);
    console.log(`Source ${req.params.id} updated to version ${source.version}`);
    res.json(source);
  } catch (err) {
    if (err instanceof SourceError) return res.status(err.status).json({ error: err.message });
    sendServerError(res, err, 'updateSource failed');
  }
};

// Memory only: the PDF is parsed and dropped, nothing is written to disk.
const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_BYTES, files: 1 },
}).single('file');

const titleFromFileName = (name) => path.parse(String(name || '')).name.slice(0, MAX_TITLE_CHARS).trim() || 'PDF';

const uploadPdfSourceController = (req, res) => {
  pdfUpload(req, res, async (uploadError) => {
    if (uploadError) {
      if (uploadError.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `The file is too large (max ${MAX_PDF_BYTES / 1024 / 1024} MB)` });
      }
      return res.status(400).json({ error: 'Invalid upload' });
    }
    if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

    const fallbackTitle = titleFromFileName(req.file.originalname);
    const { error, value } = validateSourceMeta({
      title_fi: req.body?.title_fi || fallbackTitle,
      title_en: req.body?.title_en || req.body?.title_fi || fallbackTitle,
      category: req.body?.category || undefined,
    });
    if (error) return res.status(400).json({ error });

    try {
      const source = await createPdfDraft({
        buffer: req.file.buffer,
        fileName: path.basename(String(req.file.originalname || 'document.pdf')).slice(0, 200),
        meta: value,
        user: req.user,
      });
      console.log(`PDF draft source ${source.id} created`);
      res.status(201).json(source);
    } catch (err) {
      if (err instanceof SourceError) return res.status(err.status).json({ error: err.message });
      sendServerError(res, err, 'uploadPdfSource failed');
    }
  });
};

module.exports = { listSourcesController, getSourceController, updateSourceController, uploadPdfSourceController };
