const { sendServerError } = require('../utils/sendServerError');
const { listSources, getSource } = require('../services/sourceService');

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

module.exports = { listSourcesController, getSourceController };
