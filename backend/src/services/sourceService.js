const { db } = require('../config/firebaseAdmin');
const { normalizeSource } = require('../validation/sourceInput');

const LAW_SOURCES_COLLECTION = 'lawSources';

// Everything except content (can be ~100k chars per document).
const LIST_FIELDS = [
  'title', 'title_fi', 'title_en', 'category', 'type', 'parent', 'url', 'fileUrl',
  'active', 'status', 'version', 'origin', 'updatedAt', 'updatedBy', 'uploadedAt', 'fetchedAt',
];

const sourcesCollection = () => db.collection(LAW_SOURCES_COLLECTION);

// Admin list: drafts included, without content.
const listSources = async () => {
  const snapshot = await sourcesCollection().select(...LIST_FIELDS).get();
  return snapshot.docs
    .map((doc) => normalizeSource(doc.id, doc.data()))
    .sort((a, b) => a.category.localeCompare(b.category, 'fi') || a.title_fi.localeCompare(b.title_fi, 'fi'));
};

const getSource = async (id) => {
  const doc = await sourcesCollection().doc(id).get();
  if (!doc.exists) return null;
  const data = doc.data();
  return {
    ...normalizeSource(doc.id, data),
    content: typeof data.content === 'string' ? data.content : '',
    api_context: typeof data.api_context === 'string' ? data.api_context : '',
  };
};

module.exports = { LAW_SOURCES_COLLECTION, listSources, getSource };
