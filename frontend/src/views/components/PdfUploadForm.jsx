import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import colors from '../../config/colors';

const inputClass = 'w-full border rounded px-3 py-2 text-sm font-normal mt-1';

// Admin form: a PDF becomes a draft source that is reviewed in the editor before activation.
export const PdfUploadForm = ({ isUploading, onUpload }) => {
  const { t } = useTranslation();
  const [file, setFile] = useState(null);
  const [meta, setMeta] = useState({ title_fi: '', title_en: '', category: '' });
  const [inputKey, setInputKey] = useState(0);

  const update = (field) => (e) => {
    const { value } = e.target;
    setMeta((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await onUpload(file, {
      title_fi: meta.title_fi.trim(),
      title_en: meta.title_en.trim(),
      category: meta.category.trim(),
    });
    if (ok) {
      setFile(null);
      setMeta({ title_fi: '', title_en: '', category: '' });
      setInputKey((k) => k + 1);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="border rounded p-4 mb-6 space-y-3" data-testid="pdf-upload-form">
      <h3 className="font-semibold text-sm">{t('source_admin.pdf_title')}</h3>
      <p className="text-[11px]" style={{ color: colors.darkGrey }}>{t('source_admin.pdf_help')}</p>
      <input
        key={inputKey}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => setFile(e.target.files?.[0] || null)}
        className="text-sm"
        data-testid="pdf-file-input"
      />
      <div className="grid md:grid-cols-3 gap-3">
        <label className="block text-[12px] font-medium">
          {t('source_admin.title_fi')}
          <input className={inputClass} value={meta.title_fi} onChange={update('title_fi')} maxLength={200}
            placeholder={t('source_admin.pdf_title_placeholder')} />
        </label>
        <label className="block text-[12px] font-medium">
          {t('source_admin.title_en')}
          <input className={inputClass} value={meta.title_en} onChange={update('title_en')} maxLength={200} />
        </label>
        <label className="block text-[12px] font-medium">
          {t('source_admin.category')}
          <input className={inputClass} value={meta.category} onChange={update('category')} maxLength={100} />
        </label>
      </div>
      <button
        type="submit"
        className="px-4 py-2 rounded text-white text-[12px] font-bold disabled:opacity-50"
        style={{ backgroundColor: colors.primary }}
        disabled={!file || isUploading}
        data-testid="pdf-upload-button"
      >
        {isUploading ? t('source_admin.pdf_uploading') : t('source_admin.pdf_upload')}
      </button>
    </form>
  );
};
