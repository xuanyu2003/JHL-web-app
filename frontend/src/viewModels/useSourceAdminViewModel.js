import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { getSourcesApi, getSourceApi, updateSourceApi } from '../models/sourceApi';

export const MAX_SOURCE_CHARS = 100000; // same limit as the backend (validation/sourceInput.js)

// Admin source management: list, search, open and save a source.
export const useSourceAdminViewModel = () => {
  const [sources, setSources] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [isOpening, setIsOpening] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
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
    error,
    search,
    setSearch,
    selected,
    loadSources,
    openSource,
    closeSource,
    saveSource,
  };
};
