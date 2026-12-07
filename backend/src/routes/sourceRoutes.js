const express = require('express');
const router = express.Router();
const { listSourcesController, getSourceController } = require('../controllers/sourceController');

// Mounted in app.js behind verifyToken + requireAdmin.
router.get('/', listSourcesController);
router.get('/:id', getSourceController);

module.exports = router;
