// Source (lawSources document) model helpers: limits, normalisation of legacy
// documents and validation of admin input.

const MAX_SOURCE_CHARS = 100000; // ~25k tokens, keeps prompt size and cost bounded
const MAX_TITLE_CHARS = 200;
const MAX_CATEGORY_CHARS = 100;
const SOURCE_STATUSES = ['draft', 'active'];
const ORIGIN_KINDS = ['seed', 'pdf', 'web', 'manual'];

// Legacy documents only have title/active/... : fill in the new fields on read
// so no production migration is needed.
const normalizeSource = (id, data = {}) => {
  const status = SOURCE_STATUSES.includes(data.status) ? data.status : (data.active === true ? 'active' : 'draft');
  const title = typeof data.title === 'string' ? data.title : '';
  const origin = data.origin && ORIGIN_KINDS.includes(data.origin.kind)
    ? data.origin
    : { kind: data.fileUrl ? 'pdf' : 'seed' };

  return {
    id,
    title_fi: data.title_fi || title,
    title_en: data.title_en || title,
    category: data.category || '',
    type: data.type || 'law',
    parent: data.parent || null,
    url: data.url || '',
    status,
    active: status === 'active',
    version: Number.isInteger(data.version) ? data.version : 0,
    origin,
    updatedAt: data.updatedAt || data.uploadedAt || null,
    updatedBy: data.updatedBy || null,
    fetchedAt: data.fetchedAt || null,
  };
};

const checkTitle = (value, field) => {
  if (typeof value !== 'string' || !value.trim()) return `${field} is required`;
  if (value.trim().length > MAX_TITLE_CHARS) return `${field} is too long (max ${MAX_TITLE_CHARS} characters)`;
  return null;
};

const checkCategory = (category) => {
  if (category === undefined || category === null) return null;
  if (typeof category !== 'string' || category.trim().length > MAX_CATEGORY_CHARS) {
    return `category must be a string of at most ${MAX_CATEGORY_CHARS} characters`;
  }
  return null;
};

// Titles and category shared by PUT and PDF upload. Returns { error } or { value }.
const validateSourceMeta = (body) => {
  const { title_fi, title_en, category } = body ?? {};
  const error = checkTitle(title_fi, 'title_fi') || checkTitle(title_en, 'title_en') || checkCategory(category);
  if (error) return { error };
  const value = { title_fi: title_fi.trim(), title_en: title_en.trim() };
  if (typeof category === 'string') value.category = category.trim();
  return { value };
};

// Body of PUT /api/sources/:id. Unknown fields (type, parent, uploadedBy, ...) are dropped.
// content is optional so titles/status of large legacy documents can still be edited.
const validateSourceUpdate = (body) => {
  const meta = validateSourceMeta(body);
  if (meta.error) return meta;

  const { content, status, version } = body;
  if (!SOURCE_STATUSES.includes(status)) return { error: `status must be one of: ${SOURCE_STATUSES.join(', ')}` };
  if (!Number.isInteger(version) || version < 0) return { error: 'version must be a non-negative integer' };

  const value = { ...meta.value, status, version };
  if (content !== undefined) {
    if (typeof content !== 'string' || !content.trim()) return { error: 'content must be a non-empty string' };
    if (content.length > MAX_SOURCE_CHARS) {
      return { error: `Content is too long (max ${MAX_SOURCE_CHARS} characters)`, tooLarge: true };
    }
    value.content = content;
  }
  return { value };
};

module.exports = {
  MAX_SOURCE_CHARS,
  MAX_TITLE_CHARS,
  MAX_CATEGORY_CHARS,
  SOURCE_STATUSES,
  normalizeSource,
  validateSourceMeta,
  validateSourceUpdate,
};
