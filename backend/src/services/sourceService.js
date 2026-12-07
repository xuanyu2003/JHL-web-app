const { db } = require('../config/firebaseAdmin');
const { normalizeSource } = require('../validation/sourceInput');
const { regenerateApiContext } = require('./claudeService');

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

class SourceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Admin edit with optimistic locking: the client sends the version it loaded,
// a mismatch means someone else saved in between (409) and nothing is written.
const updateSource = async (id, input, user) => {
  const ref = sourcesCollection().doc(id);
  const current = await ref.get();
  if (!current.exists) throw new SourceError(404, 'Source not found');
  const data = current.data();

  const contentChanged = input.content !== undefined && input.content !== data.content;
  const titleChanged = input.title_fi !== (data.title_fi || data.title);
  // Done before the transaction (slow network call). On failure the old description stays.
  const apiContext = (contentChanged || titleChanged)
    ? await regenerateApiContext(input.content ?? data.content ?? '', input.title_fi)
    : null;

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new SourceError(404, 'Source not found');
    const storedVersion = Number.isInteger(snap.data().version) ? snap.data().version : 0;
    if (storedVersion !== input.version) {
      throw new SourceError(409, 'Source was modified by someone else, reload');
    }

    const update = {
      title: input.title_fi, // legacy readers (chat, LawSources page) use title
      title_fi: input.title_fi,
      title_en: input.title_en,
      status: input.status,
      active: input.status === 'active',
      version: storedVersion + 1,
      updatedAt: new Date().toISOString(),
      updatedBy: { uid: user.uid, email: user.email || null },
    };
    if (input.category !== undefined) update.category = input.category;
    if (input.content !== undefined) update.content = input.content;
    if (apiContext) update.api_context = apiContext;

    tx.update(ref, update);
    const merged = { ...snap.data(), ...update };
    return { ...normalizeSource(id, merged), content: merged.content || '', api_context: merged.api_context || '' };
  });
};

module.exports = { LAW_SOURCES_COLLECTION, SourceError, listSources, getSource, updateSource };
