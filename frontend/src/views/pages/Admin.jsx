import { useTranslation } from 'react-i18next';
import { Navbar } from '../components/Navbar';
import { useEffect, useState } from 'react';
import { getTopLawsApi } from '../../models/adminApi';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { SourceAdminList } from '../components/SourceAdminList';
import { SourceEditor } from '../components/SourceEditor';
import { PdfUploadForm } from '../components/PdfUploadForm';
import { useSourceAdminViewModel } from '../../viewModels/useSourceAdminViewModel';

export const Admin = ({ authViewModel }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.startsWith('fi') ? 'fi' : 'en';
  const sourceVm = useSourceAdminViewModel();
  const [topLaws, setTopLaws] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await getTopLawsApi();
        if (mounted) setTopLaws(Array.isArray(data) ? data : []);
      } catch (e) {
        console.error('Failed to load top laws', e);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  return (
    <div className="min-h-screen bg-white pt-[50px]">
      <Navbar authViewModel={authViewModel} />

      <div className="max-w-[960px] mx-auto px-8 py-10">
        <h1 className="text-[22px] font-bold text-black mb-6">Top5 Most used law sources</h1>

        {loading ? (
          <div className="flex items-center justify-center py-8"><LoadingSpinner message={t('loading') || 'Loading...'} /></div>
        ) : (
          <div>
            {topLaws.length === 0 ? (
              <p className="text-[12px] text-[#6B6B6B]">{t('admin.no_data') || 'No data available.'}</p>
            ) : (
              <ol className="space-y-3">
                {topLaws.map((law, idx) => (
                  <li key={idx} className="flex items-center justify-between p-3 border rounded">
                    <div className="flex-1">
                      <div className="font-medium text-sm">{idx + 1}. {law.name}</div>
                      {law.link ? (
                        <a className="text-xs text-blue-600" href={law.link} target="_blank" rel="noreferrer">Open source</a>
                      ) : null}
                    </div>
                    <div className="ml-4 text-sm text-gray-600">{law.count}</div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        <section className="mt-12" data-testid="source-admin">
          <h2 className="text-[18px] font-bold text-black mb-4">{t('source_admin.title')}</h2>
          {sourceVm.error && (
            <p className="mb-4 text-[12px] text-red-600" role="alert">{sourceVm.error}</p>
          )}
          {sourceVm.isLoading ? (
            <LoadingSpinner message={t('source_admin.loading')} />
          ) : sourceVm.selected ? (
            <SourceEditor
              source={sourceVm.selected}
              isSaving={sourceVm.isSaving}
              onSave={sourceVm.saveSource}
              onClose={sourceVm.closeSource}
            />
          ) : (
            <>
              <PdfUploadForm isUploading={sourceVm.isUploading} onUpload={sourceVm.uploadPdf} />
              <SourceAdminList vm={sourceVm} lang={lang} />
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default Admin;
