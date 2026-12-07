const { sendServerError } = require('../utils/sendServerError');
const { listSources, getSource, updateSource, SourceError } = require('../services/sourceService');
const { validateSourceUpdate } = require('../validation/sourceInput');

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

module.exports = { listSourcesController, getSourceController, updateSourceController };
