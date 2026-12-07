const express = require('express');
const router = express.Router();
const {
  listSourcesController, getSourceController, updateSourceController, uploadPdfSourceController,
} = require('../controllers/sourceController');

// Mounted in app.js behind verifyToken + requireAdmin.
router.get('/', listSourcesController);
router.post('/pdf', uploadPdfSourceController);
router.get('/:id', getSourceController);
router.put('/:id', updateSourceController);

module.exports = router;
