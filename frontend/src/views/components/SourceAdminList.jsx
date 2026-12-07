import { useTranslation } from 'react-i18next';
import colors from '../../config/colors';

export const SourceStatusBadge = ({ status }) => {
  const { t } = useTranslation();
  const isActive = status === 'active';
  return (
    <span
      className="text-[10px] font-bold uppercase rounded-full px-2 py-0.5 whitespace-nowrap"
      style={{ backgroundColor: isActive ? colors.highlight : colors.thirdly, color: colors.black }}
    >
      {isActive ? t('source_admin.status_active') : t('source_admin.status_draft')}
    </span>
  );
};

// Admin list of all sources (drafts included) with search and an edit button per row.
export const SourceAdminList = ({ vm, lang }) => {
  const { t } = useTranslation();
  return (
    <div>
      <input
        type="search"
        value={vm.search}
        onChange={(e) => vm.setSearch(e.target.value)}
        placeholder={t('source_admin.search_placeholder')}
        className="w-full border rounded px-3 py-2 text-sm mb-4"
        data-testid="source-search"
      />
      <p className="text-[12px] mb-2" style={{ color: colors.darkGrey }}>
        {t('source_admin.count', { shown: vm.sources.length, total: vm.totalCount })}
      </p>
      {vm.sources.length === 0 ? (
        <p className="text-[12px]" style={{ color: colors.darkGrey }}>{t('source_admin.empty')}</p>
      ) : (
        <ul className="divide-y border rounded">
          {vm.sources.map((source) => (
            <li key={source.id} className="flex items-center justify-between gap-4 px-3 py-2">
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">
                  {lang === 'fi' ? source.title_fi : source.title_en}
                </div>
                <div className="text-[11px] truncate" style={{ color: colors.darkGrey }}>
                  {source.category}{source.parent ? ` · ${source.parent}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <SourceStatusBadge status={source.status} />
                <button
                  type="button"
                  className="text-[12px] font-medium underline disabled:opacity-50"
                  style={{ color: colors.link }}
                  onClick={() => vm.openSource(source.id)}
                  disabled={vm.isOpening}
                  data-testid="source-edit-button"
                >
                  {t('source_admin.edit')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
