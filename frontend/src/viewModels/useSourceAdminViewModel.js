import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { getSourcesApi, getSourceApi, updateSourceApi, uploadPdfSourceApi } from '../models/sourceApi';

// Same limits as the backend (validation/sourceInput.js, services/pdfSourceService.js).
export const MAX_SOURCE_CHARS = 100000;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;

// Admin source management: list, search, open and save a source.
export const useSourceAdminViewModel = () => {
  const [sources, setSources] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [isOpening, setIsOpening] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const { t } = useTranslation();

  const loadSources = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      setSources(await getSourcesApi());
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSources();
  }, [loadSources]);

  const openSource = useCallback(async (id) => {
    setIsOpening(true);
    setError('');
    try {
      setSelected(await getSourceApi(id));
    } catch (err) {
      setError(err.message);
    } finally {
      setIsOpening(false);
    }
  }, []);

  const closeSource = useCallback(() => {
    setSelected(null);
    setError('');
  }, []);

  // Saves with the version that was loaded; 409 means someone else saved first.
  const saveSource = useCallback(async (form) => {
    if (!selected || isSaving) return false;
    setIsSaving(true);
    setError('');
    try {
      const payload = {
        title_fi: form.title_fi,
        title_en: form.title_en,
        category: form.category,
        status: form.status,
        version: selected.version,
      };
      if (form.content !== selected.content) payload.content = form.content;
      const saved = await updateSourceApi(selected.id, payload);
      setSelected(saved);
      setSources((prev) => prev.map((s) => (s.id === saved.id ? { ...s, ...saved, content: undefined } : s)));
      toast.success(t('source_admin.saved'));
      return true;
    } catch (err) {
      if (err.status === 409) {
        await openSource(selected.id);
        setError(t('source_admin.conflict'));
      } else if (err.status === 413) {
        setError(t('source_admin.too_large', { max: MAX_SOURCE_CHARS }));
      } else {
        setError(err.message || t('source_admin.save_failed'));
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [selected, isSaving, openSource, t]);

  // Uploads a PDF as a draft and opens it in the editor for review.
  const uploadPdf = useCallback(async (file, meta) => {
    if (!file || isUploading) return false;
    if (file.size > MAX_PDF_BYTES) {
      setError(t('source_admin.pdf_too_large'));
      return false;
    }
    setIsUploading(true);
    setError('');
    try {
      const draft = await uploadPdfSourceApi(file, meta);
      setSources((prev) => [{ ...draft, content: undefined }, ...prev]);
      setSelected(draft);
      toast.success(t('source_admin.pdf_uploaded'));
      return true;
    } catch (err) {
      const messages = {
        400: t('source_admin.pdf_invalid'),
        413: t('source_admin.pdf_too_large'),
        422: t('source_admin.pdf_scanned'),
      };
      setError(messages[err.status] || err.message || t('source_admin.pdf_failed'));
      return false;
    } finally {
      setIsUploading(false);
    }
  }, [isUploading, t]);

  const filteredSources = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter((s) =>
      `${s.title_fi} ${s.title_en} ${s.category} ${s.parent || ''}`.toLowerCase().includes(q));
  }, [sources, search]);

  return {
    sources: filteredSources,
    totalCount: sources.length,
    isLoading,
    isOpening,
    isSaving,
    isUploading,
    error,
    search,
    setSearch,
    selected,
    loadSources,
    openSource,
    closeSource,
    saveSource,
    uploadPdf,
  };
};
