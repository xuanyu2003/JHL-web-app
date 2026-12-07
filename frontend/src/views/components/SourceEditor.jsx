import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import colors from '../../config/colors';
import { MAX_SOURCE_CHARS } from '../../viewModels/useSourceAdminViewModel';
import { SourceStatusBadge } from './SourceAdminList';

const toForm = (source) => ({
  title_fi: source.title_fi || '',
  title_en: source.title_en || '',
  category: source.category || '',
  content: source.content || '',
  status: source.status || 'draft',
});

const inputClass = 'w-full border rounded px-3 py-2 text-sm font-normal mt-1';

// Admin editor for one source. Saving needs a second click to confirm.
export const SourceEditor = ({ source, isSaving, onSave, onClose }) => {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState(() => toForm(source));
  const [confirming, setConfirming] = useState(false);
  const [loadedKey, setLoadedKey] = useState(`${source.id}:${source.version}`);

  // A reload (e.g. after a 409) or a save brings a new version: show its data.
  const sourceKey = `${source.id}:${source.version}`;
  if (sourceKey !== loadedKey) {
    setLoadedKey(sourceKey);
    setForm(toForm(source));
    setConfirming(false);
  }

  const update = (field) => (e) => {
    const { value } = e.target;
    setForm((prev) => ({ ...prev, [field]: value }));
    setConfirming(false);
  };

  const tooLong = form.content.length > MAX_SOURCE_CHARS;
  const missingTitle = !form.title_fi.trim() || !form.title_en.trim();
  const statusChanged = form.status !== source.status;

  const handleSave = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    const ok = await onSave(form);
    if (ok) setConfirming(false);
  };

  const lastEdited = source.updatedBy?.email && source.updatedAt
    ? t('source_admin.last_edited', {
      who: source.updatedBy.email,
      when: new Date(source.updatedAt).toLocaleString(i18n.language),
    })
    : t('source_admin.never_edited');

  return (
    <div className="border rounded p-4 space-y-4" data-testid="source-editor">
      <div className="flex justify-between items-start gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">{source.title_fi}</h3>
            <SourceStatusBadge status={source.status} />
          </div>
          <p className="text-[11px] mt-1" style={{ color: colors.darkGrey }}>
            {lastEdited} · {t('source_admin.version', { version: source.version })}
          </p>
        </div>
        <button type="button" className="text-[12px] underline" onClick={onClose}>
          {t('source_admin.back')}
        </button>
      </div>

      <label className="block text-[12px] font-medium">
        {t('source_admin.title_fi')}
        <input className={inputClass} value={form.title_fi} onChange={update('title_fi')} maxLength={200} />
      </label>
      <label className="block text-[12px] font-medium">
        {t('source_admin.title_en')}
        <input className={inputClass} value={form.title_en} onChange={update('title_en')} maxLength={200} />
      </label>
      <label className="block text-[12px] font-medium">
        {t('source_admin.category')}
        <input className={inputClass} value={form.category} onChange={update('category')} maxLength={100} />
      </label>
      <label className="block text-[12px] font-medium">
        {t('source_admin.status')}
        <select className={inputClass} value={form.status} onChange={update('status')}>
          <option value="draft">{t('source_admin.status_draft')}</option>
          <option value="active">{t('source_admin.status_active')}</option>
        </select>
      </label>
      <label className="block text-[12px] font-medium">
        {t('source_admin.content')}
        <textarea
          className={`${inputClass} font-mono h-[400px]`}
          value={form.content}
          onChange={update('content')}
          data-testid="source-content"
        />
        <span
          className={`text-[11px] ${tooLong ? 'text-red-600 font-bold' : ''}`}
          style={tooLong ? undefined : { color: colors.darkGrey }}
        >
          {t('source_admin.char_count', { count: form.content.length, max: MAX_SOURCE_CHARS })}
        </span>
      </label>

      {confirming && (
        <p className="text-[12px] p-3 rounded" style={{ backgroundColor: colors.thirdly }} role="alert">
          {t('source_admin.confirm_save')}
          {statusChanged && ` ${form.status === 'active' ? t('source_admin.will_be_active') : t('source_admin.will_be_draft')}`}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          className="px-4 py-2 rounded text-white text-[12px] font-bold disabled:opacity-50"
          style={{ backgroundColor: colors.primary }}
          onClick={handleSave}
          disabled={isSaving || tooLong || missingTitle}
          data-testid="source-save"
        >
          {isSaving ? t('source_admin.saving') : confirming ? t('source_admin.confirm') : t('source_admin.save')}
        </button>
        <button type="button" className="px-4 py-2 rounded border text-[12px]" onClick={onClose} disabled={isSaving}>
          {t('source_admin.cancel')}
        </button>
      </div>
    </div>
  );
};
