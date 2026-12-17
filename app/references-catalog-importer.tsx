'use client';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  History,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import {
  buildEmptyCatalogCsvTemplate,
  buildEmptyCatalogJsonTemplate,
  parseProviderCatalogFile,
} from './lib/references-catalog-import';
import {
  REF_CATALOG_SOURCES,
  REF_CATALOG_SOURCE_LABELS,
  type CatalogImportEntry,
  type CatalogImportPreviewReport,
  type RefCatalogImportRecord,
  type RefCatalogSource,
  type RefProvider,
} from './lib/references-types';

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ReferencesCatalogImporter({
  providers,
  catalogImports = [],
  ar,
  busy,
  onAction,
}: {
  providers: RefProvider[];
  catalogImports?: RefCatalogImportRecord[];
  ar: boolean;
  busy: boolean;
  onAction: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const t = (fr: string, da: string) => (ar ? da : fr);

  const [source, setSource] = useState<RefCatalogSource>('riad_m2t');
  const [filename, setFilename] = useState('');
  const [fileFormat, setFileFormat] = useState<'xlsx' | 'csv' | 'json'>('xlsx');
  const [verifiedAt, setVerifiedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [entries, setEntries] = useState<CatalogImportEntry[]>([]);
  const [preview, setPreview] = useState<CatalogImportPreviewReport | null>(null);
  const [parseError, setParseError] = useState('');
  const [createUnknownCategories, setCreateUnknownCategories] = useState(true);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [markMissingInactive, setMarkMissingInactive] = useState(false);
  const [commitReport, setCommitReport] = useState<{
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
    deactivatedCount: number;
    createdCategories: string[];
  } | null>(null);

  const riadCount = providers.filter((p) => p.catalog_source === 'riad_m2t').length;
  const customCount = providers.filter((p) => p.catalog_source !== 'riad_m2t').length;

  async function runPreview(nextEntries: CatalogImportEntry[]) {
    const res: any = await onAction({
      action: 'preview_catalog_import',
      entries: nextEntries,
    });
    if (res?.preview) setPreview(res.preview as CatalogImportPreviewReport);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError('');
    setCommitReport(null);
    setPreview(null);
    try {
      const lower = file.name.toLowerCase();
      const parsed = lower.endsWith('.xlsx')
        ? await parseProviderCatalogFile({
            filename: file.name,
            buffer: await file.arrayBuffer(),
          })
        : await parseProviderCatalogFile({
            filename: file.name,
            text: await file.text(),
          });
      setFilename(file.name);
      setFileFormat(parsed.fileFormat);
      if (parsed.suggestedSource) setSource(parsed.suggestedSource);
      setEntries(parsed.entries);
      await runPreview(parsed.entries);
    } catch (err: any) {
      setParseError(err?.message || t('Fichier catalogue invalide.', 'ملف الكتالوج غير صالح.'));
      setEntries([]);
    } finally {
      e.target.value = '';
    }
  }

  function updateEntry(index: number, patch: Partial<CatalogImportEntry>) {
    setEntries((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
    setPreview(null);
  }

  async function handleCommit() {
    if (entries.length === 0) return;
    const res: any = await onAction({
      action: 'commit_catalog_import',
      source,
      filename: filename || `catalogue.${fileFormat}`,
      fileFormat,
      verifiedAt,
      createUnknownCategories,
      updateExisting,
      markMissingInactive,
      entries,
    });
    setCommitReport({
      createdCount: res?.createdCount || 0,
      updatedCount: res?.updatedCount || 0,
      skippedCount: res?.skippedCount || 0,
      deactivatedCount: res?.deactivatedCount || 0,
      createdCategories: res?.createdCategories || [],
    });
    setPreview(null);
    setEntries([]);
  }

  return (
    <div className="ref-catalog-importer">
      <div className={`ref-riad-banner ${riadCount > 0 ? 'is-verified' : 'is-pending'}`}>
        <div className="ref-riad-banner-head">
          <FileSpreadsheet size={18} />
          <strong>
            {riadCount > 0
              ? t(
                  `Catalogue RIAD M2T : ${riadCount} fournisseur(s) officiels · ${customCount} personnalisé(s)`,
                  `كتالوج RIAD M2T: ${riadCount} مزود رسمي · ${customCount} مخصص`,
                )
              : t(
                  'Catalogue RIAD M2T : en attente de votre export officiel',
                  'كتالوج RIAD M2T: في انتظار استيراد اللائحة الرسمية',
                )}
          </strong>
        </div>
        <p className="hint">
          {riadCount === 0
            ? t(
                'Aucun fournisseur RIAD fictif n’est pré-rempli. Importez le fichier officiel RIAD M2T (.xlsx, .csv ou .json) pour alimenter la bibliothèque principale, ou ajoutez vos propres organismes ci-dessous.',
                'ما كاين حتى مزود وهمي مسجل مسبقاً. استورد الملف الرسمي لـ RIAD M2T (.xlsx أو .csv أو .json) باش تعمّر اللائحة الرئيسية، أو زيد المزودين يدوياً لتحت.',
              )
            : t(
                'Vous pouvez réimporter une mise à jour officielle à tout moment : les dossiers et contrats clients existants restent intacts.',
                'تقدر تعاود تستورد التحيين الرسمي فأي وقت بلا ما تضيع ملفات وعقود الزبناء.',
              )}
        </p>
      </div>

      <div className="row wrap">
        <label className="primary small ref-file-btn">
          <Upload size={15} />
          {t(
            'Importer un catalogue (.xlsx / .csv / .json)',
            'استيراد كتالوج (.xlsx / .csv / .json)',
          )}
          <input
            type="file"
            accept=".xlsx,.csv,.tsv,.json,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={handleFileSelect}
            hidden
          />
        </label>
        <button
          type="button"
          className="secondary small"
          onClick={() =>
            downloadText(
              'modele-catalogue-riad-soralink.csv',
              buildEmptyCatalogCsvTemplate(),
              'text/csv;charset=utf-8',
            )
          }
        >
          <Download size={14} />
          {t('Modèle CSV', 'نموذج CSV')}
        </button>
        <button
          type="button"
          className="secondary small"
          onClick={() =>
            downloadText(
              'modele-catalogue-riad-soralink.json',
              JSON.stringify(buildEmptyCatalogJsonTemplate(), null, 2),
              'application/json;charset=utf-8',
            )
          }
        >
          <Download size={14} />
          {t('Modèle JSON', 'نموذج JSON')}
        </button>
        <button
          type="button"
          className="secondary small"
          disabled={busy}
          onClick={async () => {
            try {
              const r = await fetch('/api/admin/references?view=catalog_export');
              if (!r.ok) throw new Error();
              const text = await r.text();
              downloadText(
                'soralink-catalogue-fournisseurs.json',
                text,
                'application/json;charset=utf-8',
              );
            } catch {
              setParseError(t('Export du catalogue impossible.', 'تعذّر تصدير الكتالوج.'));
            }
          }}
        >
          <Download size={14} />
          {t('Exporter le catalogue actuel', 'تصدير الكتالوج الحالي')}
        </button>
      </div>

      {parseError && (
        <div className="msg error">
          <AlertCircle size={16} />
          {parseError}
        </div>
      )}

      {commitReport && (
        <div className="msg ok">
          <CheckCircle2 size={16} />
          {t(
            `Catalogue mis à jour : ${commitReport.createdCount} ajouté(s), ${commitReport.updatedCount} actualisé(s), ${commitReport.skippedCount} ignoré(s), ${commitReport.deactivatedCount} désactivé(s).`,
            `تم تحيين الكتالوج: ${commitReport.createdCount} مضاف، ${commitReport.updatedCount} محيّن، ${commitReport.skippedCount} متجاوز، ${commitReport.deactivatedCount} معطّل.`,
          )}
        </div>
      )}

      {entries.length > 0 && (
        <div className="ref-catalog-preview">
          <div className="form-grid">
            <label className="field">
              {t('Source du catalogue', 'مصدر الكتالوج')}
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as RefCatalogSource)}
              >
                {REF_CATALOG_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {t(REF_CATALOG_SOURCE_LABELS[src][0], REF_CATALOG_SOURCE_LABELS[src][1])}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('Date de vérification', 'تاريخ التحقق')}
              <input
                type="date"
                dir="ltr"
                value={verifiedAt}
                onChange={(e) => setVerifiedAt(e.target.value)}
              />
            </label>
          </div>

          <div className="ref-checkboxes">
            <label className="check">
              <input
                type="checkbox"
                checked={createUnknownCategories}
                onChange={(e) => setCreateUnknownCategories(e.target.checked)}
              />
              {t(
                'Créer automatiquement les catégories absentes',
                'إنشاء التصنيفات الجديدة تلقائياً',
              )}
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={updateExisting}
                onChange={(e) => setUpdateExisting(e.target.checked)}
              />
              {t(
                'Mettre à jour les fournisseurs existants (historique client préservé)',
                'تحيين المزودين الموجودين مع الحفاظ على سجل الزبناء',
              )}
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={markMissingInactive}
                onChange={(e) => setMarkMissingInactive(e.target.checked)}
              />
              {t(
                'Désactiver les entrées de cette source absentes du fichier',
                'تعطيل المزودين غير الموجودين فهذا الملف',
              )}
            </label>
          </div>

          {preview ? (
            <div className="ref-import-stats">
              <span className="badge">
                {preview.totalRows} {t('ligne(s)', 'سطر')}
              </span>
              <span className="badge">
                {preview.newCount} {t('nouveau(x)', 'جديد')}
              </span>
              <span className="badge">
                {preview.updateCount} {t('mise(s) à jour', 'تحيين')}
              </span>
              {preview.duplicatesInFileCount > 0 && (
                <span className="badge warn">
                  {preview.duplicatesInFileCount} {t('doublon(s) fichier', 'مكرر بالملف')}
                </span>
              )}
              {preview.newCategories.length > 0 && (
                <span className="badge warn">
                  +{preview.newCategories.length} {t('catégorie(s)', 'تصنيف')}
                </span>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="secondary small"
              disabled={busy}
              onClick={() => void runPreview(entries)}
            >
              <FileUp size={14} />
              {t('Recalculer l’aperçu', 'إعادة المعاينة')}
            </button>
          )}

          <div className="ref-catalog-preview-list">
            {(preview
              ? preview.items
              : entries.map((entry, index) => ({ index, entry, status: 'new' as const }))
            )
              .slice(0, 60)
              .map((item) => (
                <div key={item.index} className="ref-catalog-preview-row">
                  <span className={`badge ${item.status === 'duplicate_in_file' ? 'warn' : ''}`}>
                    {item.status === 'new'
                      ? t('Nouveau', 'جديد')
                      : item.status === 'update'
                        ? t('Mise à jour', 'تحيين')
                        : t('Doublon', 'مكرر')}
                  </span>
                  <input
                    value={item.entry.name}
                    onChange={(e) => updateEntry(item.index, { name: e.target.value })}
                    aria-label={t('Nom', 'الاسم')}
                  />
                  <input
                    value={item.entry.category || ''}
                    onChange={(e) => updateEntry(item.index, { category: e.target.value })}
                    placeholder={t('Catégorie', 'التصنيف')}
                  />
                  <input
                    value={item.entry.service_type || ''}
                    onChange={(e) => updateEntry(item.index, { service_type: e.target.value })}
                    placeholder={t('Type de service', 'نوع الخدمة')}
                  />
                  <span className="hint">
                    {item.entry.fields_template.length} {t('champ(s)', 'حقل')}
                  </span>
                </div>
              ))}
            {entries.length > 60 && (
              <p className="hint">
                {t(
                  `Aperçu limité aux 60 premières lignes (${entries.length} lignes seront importées).`,
                  `المعاينة محدودة فـ 60 سطر الأولى (سيتم استيراد ${entries.length} سطر).`,
                )}
              </p>
            )}
          </div>

          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={busy || !preview}
              onClick={handleCommit}
            >
              <CheckCircle2 size={16} />
              {t('Enregistrer dans le catalogue', 'حفظ في الكتالوج')}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setEntries([]);
                setPreview(null);
              }}
            >
              {t('Annuler', 'إلغاء')}
            </button>
          </div>
        </div>
      )}

      {catalogImports.length > 0 && (
        <details className="ref-catalog-history">
          <summary>
            <History size={14} />
            {t(
              `Historique des imports catalogue (${catalogImports.length})`,
              `سجل استيرادات الكتالوج (${catalogImports.length})`,
            )}
          </summary>
          <div className="ref-tax-list">
            {catalogImports.map((imp) => (
              <div key={imp.id} className="ref-tax-row">
                <div>
                  <strong>{imp.filename}</strong>
                  <span className="hint">
                    {' '}
                    · {imp.source} · {imp.file_format.toUpperCase()} · +{imp.created_count} / ↻
                    {imp.updated_count}
                  </span>
                </div>
                <span className="hint">
                  {new Date(imp.created).toLocaleDateString(ar ? 'ar-MA' : 'fr-MA')}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
