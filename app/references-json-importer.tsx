'use client';
import { AlertTriangle, CheckCircle2, Copy, FileJson, FileUp, Info, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { TaxonomyData } from './references-admin-taxonomy';
import type { ImportPreviewReport, SoraLinkReferenceRecord } from './lib/references-types';

const GEMINI_PROMPT_TEMPLATE = `Tu es un assistant d'extraction stricte de références de facturation pour SoraLink.
Analyse les factures ci-jointes et renvoie UNIQUEMENT un JSON valide au format "soralink_references" version "1.0" :
{
  "format": "soralink_references",
  "version": "1.0",
  "records": [
    {
      "category": "Electricite",
      "provider": "Nom du fournisseur",
      "contract_name": "Maison principale",
      "fields": {
        "reference_client": "123456789",
        "numero_contrat": "987654",
        "numero_compteur": "456789"
      },
      "field_labels": {
        "reference_client": "Référence client",
        "numero_contrat": "Numéro de contrat",
        "numero_compteur": "Numéro de compteur"
      },
      "missing_fields": [],
      "uncertain_fields": [],
      "source": "gemini_invoice",
      "validation_status": "to_review"
    }
  ]
}
Règle absolue : n'invente jamais une valeur absente. Signale les valeurs douteuses dans uncertain_fields.`;

export default function ReferencesJsonImporter({
  clientId,
  taxonomy,
  ar,
  busy,
  onAction,
  onImported,
}: {
  clientId: string;
  taxonomy?: TaxonomyData;
  ar: boolean;
  busy: boolean;
  onAction: (body: Record<string, unknown>) => Promise<any>;
  onImported: () => Promise<void>;
}) {
  const t = (fr: string, da: string) => (ar ? da : fr);

  const [rawText, setRawText] = useState('');
  const [preview, setPreview] = useState<ImportPreviewReport | null>(null);
  const [editableRecords, setEditableRecords] = useState<SoraLinkReferenceRecord[]>([]);
  const [excludedIndexes, setExcludedIndexes] = useState<Set<number>>(new Set());
  const [createUnknownCategories, setCreateUnknownCategories] = useState(true);
  const [createUnknownProviders, setCreateUnknownProviders] = useState(true);
  const [createUnknownFields, setCreateUnknownFields] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [clientEditable, setClientEditable] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<any>(null);
  const [promptCopied, setPromptCopied] = useState(false);

  async function runPreview(text: string) {
    setError('');
    setReport(null);
    setPreview(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setError(
        t(
          'JSON syntaxiquement invalide. Vérifiez les accolades et guillemets.',
          'صيغة JSON غير صحيحة. راجع الأقواس وعلامات التنصيص.',
        ),
      );
      return;
    }
    try {
      const res = await onAction({
        action: 'preview_json_import',
        clientId,
        payload: parsed,
      });
      const prev = res.preview as ImportPreviewReport;
      setPreview(prev);
      setEditableRecords(prev.items.map((item) => ({ ...item.record })));
      setExcludedIndexes(new Set());
    } catch (e: any) {
      setError(e.message || t('Validation impossible.', 'تعذّر التحقق من الملف.'));
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    await runPreview(text);
  }

  function updateRecord(idx: number, patch: Partial<SoraLinkReferenceRecord>) {
    setEditableRecords((prev) => prev.map((rec, i) => (i === idx ? { ...rec, ...patch } : rec)));
  }

  function updateField(idx: number, key: string, value: string) {
    setEditableRecords((prev) =>
      prev.map((rec, i) => (i === idx ? { ...rec, fields: { ...rec.fields, [key]: value } } : rec)),
    );
  }

  async function handleCommit() {
    setError('');
    const selected = editableRecords.filter((_, idx) => !excludedIndexes.has(idx));
    if (selected.length === 0) {
      setError(t('Sélectionnez au moins un contrat à enregistrer.', 'اختار عقد واحد على الأقل.'));
      return;
    }
    try {
      const res = await onAction({
        action: 'commit_json_import',
        clientId,
        createUnknownCategories,
        createUnknownProviders,
        createUnknownFields,
        skipDuplicates,
        clientEditable,
        records: selected,
      });
      setReport(res);
      setPreview(null);
      setRawText('');
      await onImported();
    } catch (e: any) {
      setError(e.message || t('Échec de l’importation.', 'فشل الاستيراد.'));
    }
  }

  return (
    <section className="panel ref-importer-panel">
      <div className="ref-panel-head">
        <div>
          <h3>{t('Importation JSON Gemini (sans API)', 'استيراد JSON ديال Gemini (بدون API)')}</h3>
          <p className="hint">
            {t(
              'Importez un fichier JSON produit avec votre compte Gemini externe. Aperçu, corrections et détection des doublons avant enregistrement.',
              'استورد ملف JSON لي صايبتي فحساب Gemini الخارجي. معاينة، تصحيح واكتشاف التكرار قبل الحفظ.',
            )}
          </p>
        </div>
        <button
          type="button"
          className="secondary small"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(GEMINI_PROMPT_TEMPLATE);
              setPromptCopied(true);
              setTimeout(() => setPromptCopied(false), 2000);
            } catch {}
          }}
        >
          <Copy size={15} />
          {promptCopied
            ? t('Prompt Gemini copié !', 'تم نسخ برومبت Gemini!')
            : t('Copier le prompt Gemini', 'نسخ برومبت Gemini')}
        </button>
      </div>

      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}

      {report && (
        <div className="ref-import-report" role="status">
          <CheckCircle2 size={18} />
          <div>
            <strong>
              {t(
                `Importation terminée : ${report.createdCount} contrat(s) ajouté(s), ${report.skippedDuplicates} doublon(s) ignoré(s).`,
                `تم الاستيراد: ${report.createdCount} عقد مضاف، ${report.skippedDuplicates} مكرر تم تجاهله.`,
              )}
            </strong>
            {(report.createdCategories?.length > 0 ||
              report.createdProviders?.length > 0 ||
              report.createdFields?.length > 0) && (
              <p className="hint">
                {[
                  report.createdCategories?.length
                    ? `Catégories créées : ${report.createdCategories.join(', ')}`
                    : '',
                  report.createdProviders?.length
                    ? `Fournisseurs créés : ${report.createdProviders.join(', ')}`
                    : '',
                  report.createdFields?.length
                    ? `Champs créés : ${report.createdFields.join(', ')}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="ref-import-input-area">
        <label className="secondary small ref-file-label">
          <FileUp size={16} />
          <span>{t('Choisir un fichier .json', 'اختار ملف .json')}</span>
          <input type="file" accept=".json,application/json" onChange={handleFileSelect} hidden />
        </label>
        <label className="field">
          {t('Ou coller le JSON soralink_references (v1.0)', 'أو لصق JSON مباشرة')}
          <textarea
            dir="ltr"
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder='{"format":"soralink_references","version":"1.0","records":[...]}'
          />
        </label>
        <button
          type="button"
          className="secondary small"
          disabled={busy || !rawText.trim()}
          onClick={() => runPreview(rawText)}
        >
          <FileJson size={16} />
          {t('Analyser et prévisualiser', 'تحليل ومعاينة قبل الحفظ')}
        </button>
      </div>

      {preview && (
        <div className="ref-preview-box">
          <div className="ref-preview-summary">
            <span className="badge">
              {preview.totalRecords} {t('contrat(s) détecté(s)', 'عقد مكتشف')}
            </span>
            {preview.duplicatesCount > 0 && (
              <span className="badge ref-badge-warn">
                <AlertTriangle size={13} />
                {preview.duplicatesCount} {t('doublon(s) potentiel(s)', 'مكرر محتمل')}
              </span>
            )}
            {preview.uncertainCount > 0 && (
              <span className="badge ref-badge-warn">
                <Info size={13} />
                {preview.uncertainCount} {t('valeur(s) incertaine(s)', 'قيمة غير مؤكدة')}
              </span>
            )}
            {preview.missingCount > 0 && (
              <span className="badge ref-badge-warn">
                {preview.missingCount} {t('champ(s) manquant(s)', 'حقل ناقص')}
              </span>
            )}
          </div>

          {(preview.newCategories.length > 0 ||
            preview.newProviders.length > 0 ||
            preview.newFields.length > 0) && (
            <div className="ref-preview-options">
              {preview.newCategories.length > 0 && (
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={createUnknownCategories}
                    onChange={(e) => setCreateUnknownCategories(e.target.checked)}
                  />
                  {t(
                    `Créer les catégories inconnues (${preview.newCategories.join(', ')})`,
                    `إنشاء التصنيفات الجديدة (${preview.newCategories.join(', ')})`,
                  )}
                </label>
              )}
              {preview.newProviders.length > 0 && (
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={createUnknownProviders}
                    onChange={(e) => setCreateUnknownProviders(e.target.checked)}
                  />
                  {t(
                    `Créer les fournisseurs inconnus (${preview.newProviders.map((p) => p.name).join(', ')})`,
                    `إنشاء المزودين الجدد (${preview.newProviders.map((p) => p.name).join(', ')})`,
                  )}
                </label>
              )}
              {preview.newFields.length > 0 && (
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={createUnknownFields}
                    onChange={(e) => setCreateUnknownFields(e.target.checked)}
                  />
                  {t(
                    `Ajouter les nouveaux champs au dictionnaire (${preview.newFields.map((f) => f.label).join(', ')})`,
                    `إضافة الحقول الجديدة (${preview.newFields.map((f) => f.label).join(', ')})`,
                  )}
                </label>
              )}
            </div>
          )}

          <div className="ref-preview-options">
            <label className="toggle">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
              />
              {t('Ignorer automatiquement les doublons détectés', 'تجاهل العقود المكررة تلقائياً')}
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={clientEditable}
                onChange={(e) => setClientEditable(e.target.checked)}
              />
              {t('Autoriser le client à modifier ces contrats', 'السماح للزبون بالتعديل')}
            </label>
          </div>

          <div className="ref-preview-records">
            {preview.items.map((item, idx) => {
              const rec = editableRecords[idx];
              if (!rec) return null;
              const excluded = excludedIndexes.has(idx);
              const isDup = !!item.duplicateContractId || item.duplicateInBatchIndex !== null;
              return (
                <article
                  key={idx}
                  className={'panel ref-preview-record' + (excluded ? ' excluded' : '')}
                >
                  <div className="ref-panel-head">
                    <div className="row">
                      <strong>#{idx + 1}</strong>
                      {item.willCreateCategory && (
                        <span className="badge">{t('Nouvelle catégorie', 'تصنيف جديد')}</span>
                      )}
                      {item.willCreateProvider && (
                        <span className="badge">
                          {t('Nouveau fournisseur (hors RIAD)', 'مزود جديد (خارج RIAD)')}
                        </span>
                      )}
                      {isDup && (
                        <span className="badge ref-badge-warn">
                          {t('Doublon détecté', 'مكرر مكتشف')}
                          {item.duplicateContractName ? ` (${item.duplicateContractName})` : ''}
                        </span>
                      )}
                      {item.uncertainFields.length > 0 && (
                        <span className="badge ref-badge-warn">
                          {t('À vérifier : ', 'للمراجعة: ')}
                          {item.uncertainFields.join(', ')}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="secondary small"
                      onClick={() =>
                        setExcludedIndexes((prev) => {
                          const next = new Set(prev);
                          if (next.has(idx)) next.delete(idx);
                          else next.add(idx);
                          return next;
                        })
                      }
                    >
                      <Trash2 size={14} />
                      {excluded ? t('Inclure', 'إدراج') : t('Exclure', 'استثناء')}
                    </button>
                  </div>

                  {!excluded && (
                    <>
                      {item.providerSuggestions?.length > 0 && (
                        <div className="ref-quick-providers">
                          <span className="hint">{t('Suggestions :', 'اقتراحات:')}</span>
                          {item.providerSuggestions.map((sug) => (
                            <button
                              key={sug.id}
                              type="button"
                              className="chip"
                              onClick={() => updateRecord(idx, { provider: sug.name })}
                            >
                              {sug.name}
                              {sug.catalog_source === 'riad_m2t' ? ' [RIAD]' : ''}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="form-grid">
                        <label className="field">
                          {t('Catégorie', 'التصنيف')}
                          <input
                            value={rec.category}
                            onChange={(e) => updateRecord(idx, { category: e.target.value })}
                          />
                        </label>
                        <label className="field">
                          {t('Fournisseur', 'المزود')}
                          <input
                            value={rec.provider || ''}
                            onChange={(e) => updateRecord(idx, { provider: e.target.value })}
                          />
                        </label>
                        {taxonomy && taxonomy.providers.length > 0 && (
                          <label className="field">
                            {t('Associer au catalogue RIAD / existant', 'ربط بمزود من الكتالوج')}
                            <select
                              value={
                                taxonomy.providers.find(
                                  (p) =>
                                    p.name.toLowerCase() ===
                                    (rec.provider || '').trim().toLowerCase(),
                                )?.id || ''
                              }
                              onChange={(e) => {
                                const found = taxonomy.providers.find(
                                  (p) => p.id === e.target.value,
                                );
                                if (found) updateRecord(idx, { provider: found.name });
                              }}
                            >
                              <option value="">
                                {t('Conserver le nom saisi', 'الاحتفاظ بالاسم المدخل')}
                              </option>
                              {taxonomy.providers
                                .filter((p) => p.is_active)
                                .sort((a, b) => a.name.localeCompare(b.name, ar ? 'ar' : 'fr'))
                                .map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                    {p.catalog_source === 'riad_m2t' ? ' [RIAD]' : ''}
                                  </option>
                                ))}
                            </select>
                          </label>
                        )}
                        <label className="field">
                          {t('Intitulé du contrat', 'اسم العقد')}
                          <input
                            value={rec.contract_name}
                            onChange={(e) => updateRecord(idx, { contract_name: e.target.value })}
                          />
                        </label>
                        <label className="field">
                          {t('Validation', 'حالة التحقق')}
                          <select
                            value={rec.validation_status || 'to_review'}
                            onChange={(e) =>
                              updateRecord(idx, {
                                validation_status: e.target.value as 'verified' | 'to_review',
                              })
                            }
                          >
                            <option value="to_review">{t('À vérifier', 'للمراجعة')}</option>
                            <option value="verified">{t('Vérifié', 'مؤكد')}</option>
                          </select>
                        </label>
                      </div>

                      {item.providerSuggestions?.length > 0 && (
                        <div className="ref-quick-providers">
                          <span className="hint">{t('Suggestions :', 'اقتراحات:')}</span>
                          {item.providerSuggestions.map((sug) => (
                            <button
                              key={sug.id}
                              type="button"
                              className="chip"
                              onClick={() => updateRecord(idx, { provider: sug.name })}
                            >
                              {sug.name}
                              {sug.catalog_source === 'riad_m2t' ? ' [RIAD]' : ''}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="form-grid">
                        {Object.entries(rec.fields).map(([key, val]) => {
                          const uncertain = item.uncertainFields.includes(key);
                          const missing = item.missingFields.includes(key);
                          return (
                            <label
                              key={key}
                              className={
                                'field' + (uncertain || missing ? ' ref-field-attention' : '')
                              }
                            >
                              <span>
                                {rec.field_labels?.[key] || key}
                                {uncertain ? ` (${t('incertain', 'غير مؤكد')})` : ''}
                                {missing ? ` (${t('manquant', 'ناقص')})` : ''}
                              </span>
                              <input
                                dir="ltr"
                                value={val}
                                onChange={(e) => updateField(idx, key, e.target.value)}
                              />
                            </label>
                          );
                        })}
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>

          <div className="row">
            <button type="button" className="primary" disabled={busy} onClick={handleCommit}>
              <CheckCircle2 size={16} />
              {t('Confirmer et enregistrer l’importation', 'تأكيد وحفظ الاستيراد')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
