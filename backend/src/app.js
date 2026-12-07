const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const { verifyToken } = require('./middleware/authMiddleware');
const { requireAdmin } = require('./middleware/requireAdmin');
const userRoutes = require('./routes/userRoutes');
const claudeRoutes = require('./routes/claudeRoutes');
const chatRoutes = require('./routes/chatRoutes');
const folderRoutes = require('./routes/folderRoutes');
const adminRoutes = require('./routes/adminRoutes');
const sourceRoutes = require('./routes/sourceRoutes');

const app = express();

// Security headers (nosniff, frame protection, HSTS, ...) and no x-powered-by.
app.use(helmet());

const corsOptions = {
  origin: [
    'http://localhost:3000',
    'https://jhl-project-4ff62.web.app'
  ],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.options(/(.*)/,  cors(corsOptions));

// Source edits carry up to MAX_SOURCE_CHARS (100k multi-byte chars), so /api/sources
// gets its own 1 MB parser that runs only after the admin check (see below).
const defaultJson = express.json();
app.use((req, res, next) => (req.path.startsWith('/api/sources') ? next() : defaultJson(req, res, next)));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'Backend is running!' });
});

// Protected routes
app.use('/api/users', verifyToken, userRoutes);
app.use('/api/claude', claudeRoutes);
app.use('/api/chats', verifyToken, chatRoutes);
app.use('/api/folders', verifyToken, folderRoutes);
// Admin only (Firebase custom claim admin: true)
app.use('/api/admin', verifyToken, requireAdmin, adminRoutes);
app.use('/api/sources', verifyToken, requireAdmin, express.json({ limit: '1mb' }), sourceRoutes);

// Unknown routes: JSON 404 instead of Express's default HTML page.
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Central error handler: never send stack traces or internal messages to the client.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large' });
  }
  console.error('Unhandled error:', err.message);
  if (res.headersSent) return res.end();
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;