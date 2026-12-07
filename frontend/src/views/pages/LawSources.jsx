import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { Navbar } from '../components/Navbar';
import { Button } from '../components/Button';
import { Link } from 'react-router-dom';
import colors from '../../config/colors';

const buildCategoriesFromFirestore = (docs, tesLinks = {}) => {
  const categoryMap = {};

  docs.forEach((doc) => {
    const data = doc.data();
    const cat = data.category || 'Muut';

    if (!categoryMap[cat]) {
      categoryMap[cat] = {
        id: cat,
        title: cat,
        title_en: cat,
        title_fi: cat,
        sources: [],
      };
    }

    if (data.type === 'tes_chunk') {
      const parentId = `tes:${data.parent}`;
      const existing = categoryMap[cat].sources.find(s => s.id === parentId);
      if (!existing) {
        categoryMap[cat].sources.push({
          id: parentId,
          type: 'link',
          title: data.parent,
          title_en: data.parent,
          title_fi: data.parent,
          url: tesLinks[data.parent] || '',
        });
      }
    } else {
      // Uploaded PDFs are no longer stored as files (only their text), so old
      // /uploads/ links would be dead: show no link for them.
      const rawUrl = data.url || data.fileUrl || '';
      const url = rawUrl.startsWith('/uploads/') ? '' : rawUrl;

      categoryMap[cat].sources.push({
        id: doc.id,
        type: 'link',
        title: data.title || doc.id,
        title_en: data.title_en || data.title || doc.id,
        title_fi: data.title_fi || data.title || doc.id,
        url,
      });
    }
  });

  return Object.values(categoryMap).sort((a, b) => a.title.localeCompare(b.title, 'fi'));
};

export const LawSources = ({ authViewModel }) => {
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditMode, setIsEditMode] = useState(false);
  // Source management is admin only; the backend enforces this too (requireAdmin).
  const canEdit = authViewModel?.isAdmin === true;
  const [search, setSearch] = useState('');
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryTitle, setNewCategoryTitle] = useState('');
  const [sourceDrafts, setSourceDrafts] = useState({});
  const [collapsedCategories, setCollapsedCategories] = useState({});
  const addCategoryRef = useRef(null);
  const sourceDraftRefs = useRef({});
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.startsWith('fi') ? 'fi' : 'en';

  useEffect(() => {
    const loadFromFirestore = async () => {
      try {
        setIsLoading(true);
        const [snap, tesSnap] = await Promise.all([
          getDocs(query(collection(db, 'lawSources'), where('active', '==', true))),
          getDocs(collection(db, 'tesParents'))
        ]);
        const tesLinks = {};
        tesSnap.docs.forEach(doc => { tesLinks[doc.id] = doc.data().link || ''; });
        const built = buildCategoriesFromFirestore(snap.docs, tesLinks);
        setCategories(built);
      } catch (err) {
        console.error('Failed to load law sources:', err);
        toast.error('Failed to load law sources');
      } finally {
        setIsLoading(false);
      }
    };
    loadFromFirestore();
  }, []);

  const getTitle = (item) => {
    const translation = t(`law_sources.categories.${item.title}`, { defaultValue: '' });
    if (translation) return translation;
    if (lang === 'fi' && item.title_fi) return item.title_fi;
    if (item.title_en) return item.title_en;
    return item.title;
  };

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map((category) => {
        const categoryMatch = category.title.toLowerCase().includes(q)
          || category.title_fi?.toLowerCase().includes(q)
          || category.title_en?.toLowerCase().includes(q);
        const matchingSources = category.sources.filter((source) => {
          const haystack = `${source.title} ${source.title_fi || ''} ${source.title_en || ''} ${source.url || ''}`.toLowerCase();
          return haystack.includes(q);
        });
        return { ...category, sources: categoryMatch ? category.sources : matchingSources };
      })
      .filter((category) => category.sources.length > 0);
  }, [categories, search]);

  const handleToggleEdit = () => {
    setIsEditMode((prev) => !prev);
    setShowAddCategory(false);
    setSourceDrafts({});
  };

  const handleAddCategoryToggle = () => {
    setShowAddCategory((prev) => !prev);
    setNewCategoryTitle('');
  };

  const handleAddCategory = () => {
    const title = newCategoryTitle.trim();
    if (!title) return;
    setCategories((prev) => [{ id: title, title, title_en: title, title_fi: title, sources: [] }, ...prev]);
    setShowAddCategory(false);
    setNewCategoryTitle('');
  };

  const handleToggleCategory = (categoryId) => {
    setCollapsedCategories((prev) => ({ ...prev, [categoryId]: !prev[categoryId] }));
  };

  const handleDeleteCategory = (categoryId) => {
    setCategories((prev) => prev.filter((category) => category.id !== categoryId));
  };

  const handleDeleteSource = (categoryId, sourceId) => {
    setCategories((prev) => prev.map((category) => {
      if (category.id !== categoryId) return category;
      return { ...category, sources: category.sources.filter((source) => source.id !== sourceId) };
    }));
  };

  const handleOpenSourceDraft = (categoryId) => {
    setSourceDrafts((prev) => ({
      ...prev,
      [categoryId]: { open: true, title: '', url: '' }
    }));
  };

  const isSourceDraftEmpty = (draft) => {
    if (!draft) return true;
    return !draft.title?.trim() && !draft.url?.trim();
  };

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (showAddCategory && !newCategoryTitle.trim()) {
        if (addCategoryRef.current && !addCategoryRef.current.contains(event.target)) {
          setShowAddCategory(false);
        }
      }
      setSourceDrafts((prev) => {
        let hasChanges = false;
        const next = { ...prev };
        Object.entries(prev).forEach(([categoryId, draft]) => {
          if (!draft?.open || !isSourceDraftEmpty(draft)) return;
          const draftRef = sourceDraftRefs.current[categoryId];
          if (draftRef && draftRef.contains(event.target)) return;
          next[categoryId] = { ...draft, open: false };
          hasChanges = true;
        });
        return hasChanges ? next : prev;
      });
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showAddCategory, newCategoryTitle]);

  const handleSourceDraftChange = (categoryId, field, value) => {
    setSourceDrafts((prev) => ({
      ...prev,
      [categoryId]: { ...prev[categoryId], [field]: value }
    }));
  };

  // PDF sources are uploaded on the admin page (stored as drafts there).
  const handleAddSource = (categoryId) => {
    const draft = sourceDrafts[categoryId];
    if (!draft) return;
    const title = draft.title.trim();
    const url = draft.url.trim();
    if (!title || !url) return;

    const source = { id: Date.now(), type: 'link', title, title_en: title, title_fi: title, url };
    setCategories((prev) => prev.map((category) => {
      if (category.id !== categoryId) return category;
      return { ...category, sources: [...category.sources, source] };
    }));
    setSourceDrafts((prev) => ({
      ...prev,
      [categoryId]: { open: false, title: '', url: '' }
    }));
  };

  const renderSource = (categoryId, source) => (
    <div key={source.id} className="flex items-start justify-between gap-6 py-2">
      <div>
        <div className="text-sm font-semibold" style={{ color: colors.black }}>{getTitle(source)}</div>
        <a href={source.url} target="_blank" rel="noreferrer" className="text-sm underline" style={{ color: colors.link }}>
          {source.url}
        </a>
      </div>
      {isEditMode && (
        <button type="button" onClick={() => handleDeleteSource(categoryId, source.id)} style={{ color: colors.darkGrey }}>
          ✕
        </button>
      )}
    </div>
  );

  if (isLoading) {
    return (
      <div className="min-h-screen pt-[50px]" style={{ backgroundColor: colors.white }}>
        <Navbar authViewModel={authViewModel} />
        <div className="flex items-center justify-center h-64">
          <p className="text-sm" style={{ color: colors.darkGrey }}>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-[50px]" style={{ color: colors.black, backgroundColor: colors.white }}>
      <Navbar authViewModel={authViewModel} />
      <div className="max-w-[980px] mx-auto px-8 py-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-xl font-bold mb-1" style={{ color: colors.black }}>{t('law_sources.title')}</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-full px-4 h-[36px]" style={{ backgroundColor: colors.lightGrey }}>
              <span className="text-3xl" style={{ color: colors.darkGrey }}>⌕</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('law_sources.search_placeholder')}
                className="bg-transparent text-xs w-[160px] outline-none"
              />
            </div>
            {canEdit && categories.length > 0 && (
              <Button size="small" variant="red" className="px-6" onClick={handleToggleEdit}>
                {isEditMode ? t('law_sources.save') : t('law_sources.edit')}
              </Button>
            )}
          </div>
        </div>

        <div className="mt-6">
          {canEdit && (isEditMode || categories.length === 0) && !showAddCategory && (
            <button
              type="button"
              onClick={handleAddCategoryToggle}
              className="flex items-center gap-2 rounded-full px-4 py-2 text-xs"
              style={{ backgroundColor: colors.lightGrey, color: colors.darkGrey }}
            >
              <span className="text-sm font-bold">＋</span>
              {t('law_sources.add_category')}
            </button>
          )}
          {showAddCategory && (
            <div ref={addCategoryRef} className="mt-2 flex items-center gap-4 rounded-full px-6 py-2 max-w-[560px]" style={{ backgroundColor: colors.lightGrey }}>
              <span className="text-xs w-[64px]" style={{ color: colors.darkGrey }}>{t('law_sources.source_title')}</span>
              <input
                value={newCategoryTitle}
                onChange={(event) => setNewCategoryTitle(event.target.value)}
                placeholder={t('law_sources.category_name_placeholder')}
                className="flex-1 rounded-full px-4 py-2 text-xs outline-none"
                style={{ backgroundColor: colors.white, color: colors.black }}
              />
              <button type="button" onClick={handleAddCategory} className="text-xs rounded-full px-4 py-2" style={{ backgroundColor: colors.grey, color: colors.darkGrey }}>
                {t('law_sources.add')}
              </button>
            </div>
          )}
        </div>

        <div className="mt-12 space-y-8">
          {filteredCategories.map((category) => {
            const draft = sourceDrafts[category.id];
            const canDeleteCategory = isEditMode && category.sources.length === 0;
            const isCollapsed = Boolean(collapsedCategories[category.id]);

            return (
              <div key={category.id} className="pb-6">
                <div className="flex items-center justify-between">
                  <button type="button" onClick={() => handleToggleCategory(category.id)} className="flex items-center gap-4 text-sm font-semibold" style={{ color: colors.black }}>
                    <span className="text-base" style={{ color: colors.grey }}>{isCollapsed ? '▸' : '▾'}</span>
                    {getTitle(category)}
                  </button>
                  {canDeleteCategory && (
                    <button type="button" onClick={() => handleDeleteCategory(category.id)} style={{ color: colors.darkGrey }}>✕</button>
                  )}
                </div>
                <div className="mt-2 border-b" style={{ borderColor: colors.grey }} />
                {!isCollapsed && (
                  <>
                    <div className="mt-3">
                      {category.sources.map((source) => renderSource(category.id, source))}
                    </div>
                    {isEditMode && (
                      <div className="mt-4">
                        {!draft?.open && (
                          <button type="button" onClick={() => handleOpenSourceDraft(category.id)} className="flex items-center gap-2 rounded-full px-4 py-2 text-xs" style={{ backgroundColor: colors.lightGrey, color: colors.darkGrey }}>
                            <span className="text-sm font-bold">＋</span>
                            {t('law_sources.add_source')}
                          </button>
                        )}
                        {draft?.open && (
                          <>
                            <div
                              ref={(node) => {
                                if (node) sourceDraftRefs.current[category.id] = node;
                                else delete sourceDraftRefs.current[category.id];
                              }}
                              className="mt-2 rounded-2xl px-8 py-4 max-w-[760px]"
                              style={{ backgroundColor: colors.lightGrey }}
                            >
                              {(() => {
                                return (
                                  <>
                                    <div className="flex items-center gap-5">
                                      <span className="text-xs w-[72px]" style={{ color: colors.darkGrey }}>{t('law_sources.source_title')}</span>
                                      <input
                                        value={draft.title}
                                        onChange={(event) => handleSourceDraftChange(category.id, 'title', event.target.value)}
                                        placeholder={t('law_sources.source_title_placeholder')}
                                        className="flex-1 rounded-full px-4 py-2 text-xs outline-none"
                                        style={{ backgroundColor: colors.white, color: colors.black }}
                                      />
                                      <button type="button" onClick={() => handleAddSource(category.id)} className="text-xs rounded-full px-4 py-2" style={{ backgroundColor: colors.darkGrey, color: colors.white }}>
                                        {t('law_sources.add')}
                                      </button>
                                    </div>
                                    <div className="my-3 border-b" style={{ borderColor: colors.grey }} />
                                    <div className="flex items-center gap-5">
                                      <span className="text-xs w-[72px]" style={{ color: colors.darkGrey }}>{t('law_sources.source_url')}</span>
                                      <input
                                        value={draft.url}
                                        onChange={(event) => handleSourceDraftChange(category.id, 'url', event.target.value)}
                                        placeholder={t('law_sources.source_url_placeholder')}
                                        className="flex-1 rounded-full px-4 py-2 text-xs outline-none"
                                        style={{ backgroundColor: colors.white, color: colors.black }}
                                      />
                                    </div>
                                    <p className="mt-3 text-xs" style={{ color: colors.darkGrey }}>
                                      {t('law_sources.pdf_moved')}{' '}
                                      <Link to="/admin" className="underline" style={{ color: colors.link }}>{t('law_sources.manage_sources')}</Link>
                                    </p>
                                  </>
                                );
                              })()}
                            </div>
                            <div className="mt-3 w-full max-w-[760px] mx-auto">
                              <div className="grid grid-cols-[auto_1fr_auto] items-center">
                                <div className="w-[72px]" />
                                <div className="flex justify-center">
                                  <p className="text-[11px] italic text-center whitespace-nowrap truncate" style={{ color: '#c53030' }}>{t('law_sources.disclaimer')}</p>
                                </div>
                                <div />
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default LawSources;
