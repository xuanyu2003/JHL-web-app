const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
require('dotenv').config();

const { verifyToken } = require('./middleware/authMiddleware');
const { requireAdmin } = require('./middleware/requireAdmin');
const userRoutes = require('./routes/userRoutes');
const claudeRoutes = require('./routes/claudeRoutes');
const chatRoutes = require('./routes/chatRoutes');
const folderRoutes = require('./routes/folderRoutes');
const lawSourceRoutes = require('./routes/lawSourceRoutes');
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

// Source edits carry up to MAX_SOURCE_CHARS (100k chars, multi-byte Finnish):
// allow a larger body only there. Parsed bodies are skipped by the global parser.
app.use('/api/sources', express.json({ limit: '1mb' }));
app.use(express.json());
// Uploaded source PDFs. Only .pdf files are served, always as application/pdf
// with nosniff, so a disguised HTML/JS upload can never run in the browser.
app.use(
  '/uploads',
  (req, res, next) => {
    if (!req.path.toLowerCase().endsWith('.pdf')) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  },
  express.static(path.join(__dirname, '../uploads'), {
    setHeaders: (res) => res.setHeader('Content-Type', 'application/pdf'),
  })
);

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
app.use('/api/law-sources', verifyToken, requireAdmin, lawSourceRoutes);
app.use('/api/admin', verifyToken, requireAdmin, adminRoutes);
app.use('/api/sources', verifyToken, requireAdmin, sourceRoutes);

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