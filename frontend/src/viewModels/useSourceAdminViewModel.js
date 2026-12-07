import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSourcesApi, getSourceApi } from '../models/sourceApi';

// Admin source management: list, search and open a source for editing.
export const useSourceAdminViewModel = () => {
  const [sources, setSources] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [isOpening, setIsOpening] = useState(false);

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

  const closeSource = useCallback(() => setSelected(null), []);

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
    error,
    search,
    setSearch,
    selected,
    loadSources,
    openSource,
    closeSource,
  };
};
