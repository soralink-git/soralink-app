'use client';
import { Edit3, Plus, Save, Search, Star, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  parseFieldsTemplate,
  REF_CATALOG_SOURCES,
  REF_CATALOG_SOURCE_LABELS,
  REF_FIELD_TYPES,
  REF_FIELD_TYPE_LABELS,
  type ProviderFieldTemplate,
  type RefCatalogImportRecord,
  type RefCatalogSource,
  type RefCategory,
  type RefContractType,
  type RefFieldDefinition,
  type RefFieldType,
  type RefProvider,
} from './lib/references-types';
import ReferencesCatalogImporter from './references-catalog-importer';

export type TaxonomyData = {
  categories: RefCategory[];
  providers: RefProvider[];
  contractTypes: RefContractType[];
  fieldDefinitions: RefFieldDefinition[];
};

export default function ReferencesAdminTaxonomy({
  taxonomy,
  catalogImports = [],
  ar,
  busy,
  onAction,
}: {
  taxonomy: TaxonomyData;
  catalogImports?: RefCatalogImportRecord[];
  ar: boolean;
  busy: boolean;
  onAction: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const t = (fr: string, da: string) => (ar ? da : fr);

  const [catNameFr, setCatNameFr] = useState('');
  const [catNameAr, setCatNameAr] = useState('');
  const [catParentId, setCatParentId] = useState('');

  const [provEditId, setProvEditId] = useState<string | null>(null);
  const [provName, setProvName] = useState('');
  const [provCatId, setProvCatId] = useState('');
  const [provSubcat, setProvSubcat] = useState('');
  const [provServiceType, setProvServiceType] = useState('');
  const [provWeb, setProvWeb] = useState('');
  const [provLogo, setProvLogo] = useState('');
  const [provCode, setProvCode] = useState('');
  const [provSource, setProvSource] = useState<RefCatalogSource>('custom');
  const [provVerifiedAt, setProvVerifiedAt] = useState('');
  const [provTemplate, setProvTemplate] = useState<ProviderFieldTemplate[]>([]);

  const [provSearch, setProvSearch] = useState('');
  const [provCatFilter, setProvCatFilter] = useState('');
  const [provServiceFilter, setProvServiceFilter] = useState('');
  const [provViewMode, setProvViewMode] = useState<
    'az' | 'favorites' | 'recent' | 'riad_m2t' | 'custom'
  >('az');

  const [ctNameFr, setCtNameFr] = useState('');
  const [ctNameAr, setCtNameAr] = useState('');
  const [ctCatId, setCtCatId] = useState('');

  const [fldKey, setFldKey] = useState('');
  const [fldLabelFr, setFldLabelFr] = useState('');
  const [fldLabelAr, setFldLabelAr] = useState('');
  const [fldType, setFldType] = useState<RefFieldType>('text');
  const [fldScopeType, setFldScopeType] = useState<'global' | 'category' | 'provider'>('global');
  const [fldScopeId, setFldScopeId] = useState('');
  const [fldRequired, setFldRequired] = useState(false);

  const rootCategories = taxonomy.categories.filter((c) => !c.parent_id);

  return (
    <div className="ref-taxonomy-grid">
      <section className="panel">
        <h2>{t('Catégories & sous-catégories', 'التصنيفات والفئات الفرعية')}</h2>
        <p className="hint">
          {t(
            'Liste ouverte : ajoutez, modifiez ou désactivez librement vos catégories et sous-catégories.',
            'قائمة مفتوحة: زيد، بدّل أو عطّل التصنيفات والفئات الفرعية بحرية.',
          )}
        </p>
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!catNameFr.trim()) return;
            await onAction({
              action: 'upsert_category',
              nameFr: catNameFr,
              nameAr: catNameAr,
              parentId: catParentId || null,
            });
            setCatNameFr('');
            setCatNameAr('');
            setCatParentId('');
          }}
        >
          <label className="field">
            {t('Nom (FR) *', 'الاسم (فرنسية) *')}
            <input
              required
              value={catNameFr}
              onChange={(e) => setCatNameFr(e.target.value)}
              placeholder={t('Ex: Gaz, Syndic, École…', 'مثلاً: الغاز، السانديك…')}
            />
          </label>
          <label className="field">
            {t('Nom (AR)', 'الاسم (عربية)')}
            <input
              value={catNameAr}
              onChange={(e) => setCatNameAr(e.target.value)}
              placeholder="الاسم بالعربية"
            />
          </label>
          <label className="field">
            {t('Catégorie parente (si sous-catégorie)', 'التصنيف الرئيسي (اختياري)')}
            <select value={catParentId} onChange={(e) => setCatParentId(e.target.value)}>
              <option value="">{t('Aucune (catégorie principale)', 'بدون (تصنيف رئيسي)')}</option>
              {rootCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_fr}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="primary small" disabled={busy}>
            <Plus size={16} />
            {t('Ajouter la catégorie', 'إضافة التصنيف')}
          </button>
        </form>

        <div className="ref-tax-list">
          {taxonomy.categories.map((cat) => {
            const parent = cat.parent_id
              ? taxonomy.categories.find((p) => p.id === cat.parent_id)
              : null;
            return (
              <div key={cat.id} className="ref-tax-row">
                <div>
                  <strong>
                    {parent ? `${parent.name_fr} › ` : ''}
                    {cat.name_fr}
                  </strong>
                  {cat.name_ar && <span className="hint"> · {cat.name_ar}</span>}
                </div>
                <button
                  type="button"
                  className="secondary small"
                  disabled={busy}
                  onClick={() =>
                    onAction({
                      action: 'toggle_category',
                      id: cat.id,
                      isActive: !cat.is_active,
                    })
                  }
                >
                  {cat.is_active ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                  {cat.is_active ? t('Active', 'مفعّلة') : t('Désactivée', 'معطّلة')}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel ref-panel-wide">
        <h2>
          {t(
            'Catalogue des fournisseurs & organismes (RIAD M2T + personnalisés)',
            'كتالوج المزودين والمؤسسات (RIAD M2T + مخصص)',
          )}
        </h2>
        <ReferencesCatalogImporter
          providers={taxonomy.providers}
          catalogImports={catalogImports}
          ar={ar}
          busy={busy}
          onAction={onAction}
        />

        <form
          className="ref-provider-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!provName.trim()) return;
            await onAction({
              action: 'upsert_provider',
              id: provEditId || undefined,
              name: provName,
              categoryId: provCatId || null,
              subcategory: provSubcat,
              serviceType: provServiceType,
              logoUrl: provLogo,
              externalCode: provCode,
              catalogSource: provSource,
              verifiedAt: provVerifiedAt || undefined,
              fieldsTemplate: provTemplate.filter((f) => f.label_fr.trim() && f.field_key.trim()),
              website: provWeb,
            });
            setProvEditId(null);
            setProvName('');
            setProvCatId('');
            setProvSubcat('');
            setProvServiceType('');
            setProvWeb('');
            setProvLogo('');
            setProvCode('');
            setProvSource('custom');
            setProvVerifiedAt('');
            setProvTemplate([]);
          }}
        >
          <h3>
            {provEditId
              ? t('Modifier le fournisseur sélectionné', 'تعديل المزود المحدد')
              : t('Ajouter un fournisseur ou organisme manuellement', 'إضافة مزود أو مؤسسة يدوياً')}
          </h3>
          <div className="form-grid">
            <label className="field">
              {t('Nom officiel du fournisseur *', 'الاسم الرسمي للمزود *')}
              <input
                required
                value={provName}
                onChange={(e) => setProvName(e.target.value)}
                placeholder={t(
                  'Ex: Organisme local, Fournisseur hors RIAD…',
                  'مثلاً: مزود محلي أو خارج RIAD…',
                )}
              />
            </label>
            <label className="field">
              {t('Catégorie associée', 'التصنيف المرتبط')}
              <select value={provCatId} onChange={(e) => setProvCatId(e.target.value)}>
                <option value="">{t('Toutes / non liée', 'غير محدد')}</option>
                {taxonomy.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_fr}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('Sous-catégorie (facultatif)', 'الفئة الفرعية (اختياري)')}
              <input
                value={provSubcat}
                onChange={(e) => setProvSubcat(e.target.value)}
                placeholder={t('Ex: Fibre, Impôt local…', 'مثلاً: الألياف…')}
              />
            </label>
            <label className="field">
              {t('Type de service', 'نوع الخدمة')}
              <input
                value={provServiceType}
                onChange={(e) => setProvServiceType(e.target.value)}
                placeholder={t('Ex: Facture récurrente, Vignette…', 'مثلاً: فاتورة دورية…')}
              />
            </label>
            <label className="field">
              {t('Source du catalogue', 'مصدر الكتالوج')}
              <select
                value={provSource}
                onChange={(e) => setProvSource(e.target.value as RefCatalogSource)}
              >
                {REF_CATALOG_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {t(REF_CATALOG_SOURCE_LABELS[src][0], REF_CATALOG_SOURCE_LABELS[src][1])}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t('Code RIAD / externe (facultatif)', 'الرمز الخارجي (اختياري)')}
              <input
                dir="ltr"
                value={provCode}
                onChange={(e) => setProvCode(e.target.value)}
                placeholder="EX-001"
              />
            </label>
            <label className="field">
              {t('Logo (URL https facultative)', 'رابط الشعار (اختياري)')}
              <input
                dir="ltr"
                value={provLogo}
                onChange={(e) => setProvLogo(e.target.value)}
                placeholder="https://..."
              />
            </label>
            <label className="field">
              {t('Site web (facultatif)', 'الموقع (اختياري)')}
              <input
                dir="ltr"
                value={provWeb}
                onChange={(e) => setProvWeb(e.target.value)}
                placeholder="https://..."
              />
            </label>
            <label className="field">
              {t('Dernière vérification', 'آخر تحقق')}
              <input
                type="date"
                dir="ltr"
                value={provVerifiedAt}
                onChange={(e) => setProvVerifiedAt(e.target.value)}
              />
            </label>
          </div>

          <div className="ref-template-builder">
            <div className="ref-panel-head">
              <strong>
                {t(
                  'Modèle de champs de référence du fournisseur',
                  'نموذج حقول المرجعية الخاص بالمزود',
                )}
              </strong>
              <button
                type="button"
                className="secondary small"
                onClick={() =>
                  setProvTemplate((prev) => [
                    ...prev,
                    { field_key: '', label_fr: '', field_type: 'identifier', is_required: false },
                  ])
                }
              >
                <Plus size={14} />
                {t('Ajouter un champ modèle', 'إضافة حقل')}
              </button>
            </div>
            {provTemplate.map((tpl, idx) => (
              <div key={idx} className="ref-field-row">
                <input
                  value={tpl.label_fr}
                  onChange={(e) => {
                    const label = e.target.value;
                    setProvTemplate((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              label_fr: label,
                              field_key:
                                item.field_key ||
                                label
                                  .normalize('NFD')
                                  .replace(/[\u0300-\u036f]/g, '')
                                  .toLowerCase()
                                  .replace(/[^a-z0-9]+/g, '_')
                                  .replace(/^_+|_+$/g, ''),
                            }
                          : item,
                      ),
                    );
                  }}
                  placeholder={t('Libellé (ex: Numéro de compteur)', 'اسم الحقل')}
                />
                <input
                  dir="ltr"
                  value={tpl.field_key}
                  onChange={(e) =>
                    setProvTemplate((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, field_key: e.target.value } : item,
                      ),
                    )
                  }
                  placeholder="numero_compteur"
                />
                <select
                  value={tpl.field_type}
                  onChange={(e) =>
                    setProvTemplate((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, field_type: e.target.value as RefFieldType } : item,
                      ),
                    )
                  }
                >
                  {REF_FIELD_TYPES.map((ft) => (
                    <option key={ft} value={ft}>
                      {t(REF_FIELD_TYPE_LABELS[ft][0], REF_FIELD_TYPE_LABELS[ft][1])}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="secondary small"
                  aria-label={t('Supprimer', 'حذف')}
                  onClick={() => setProvTemplate((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <div className="row">
            <button type="submit" className="primary small" disabled={busy}>
              <Plus size={16} />
              {provEditId
                ? t('Enregistrer les modifications', 'حفظ التعديلات')
                : t('Ajouter le fournisseur', 'إضافة المزود')}
            </button>
            {provEditId && (
              <button
                type="button"
                className="secondary small"
                onClick={() => {
                  setProvEditId(null);
                  setProvName('');
                  setProvCatId('');
                  setProvSubcat('');
                  setProvServiceType('');
                  setProvWeb('');
                  setProvLogo('');
                  setProvCode('');
                  setProvSource('custom');
                  setProvVerifiedAt('');
                  setProvTemplate([]);
                }}
              >
                {t('Annuler l’édition', 'إلغاء التعديل')}
              </button>
            )}
          </div>
        </form>

        <div className="ref-provider-toolbar">
          <div className="ref-search-input-wrap">
            <Search size={15} />
            <input
              value={provSearch}
              onChange={(e) => setProvSearch(e.target.value)}
              placeholder={t(
                'Rechercher par nom, catégorie, code ou type de service…',
                'البحث بالاسم، التصنيف أو نوع الخدمة…',
              )}
            />
          </div>
          <select value={provCatFilter} onChange={(e) => setProvCatFilter(e.target.value)}>
            <option value="">{t('Toutes les catégories', 'جميع التصنيفات')}</option>
            {taxonomy.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name_fr}
              </option>
            ))}
          </select>
          <select value={provServiceFilter} onChange={(e) => setProvServiceFilter(e.target.value)}>
            <option value="">{t('Tous types de service', 'كل أنواع الخدمات')}</option>
            {Array.from(new Set(taxonomy.providers.map((p) => p.service_type).filter(Boolean))).map(
              (svc) => (
                <option key={svc} value={svc}>
                  {svc}
                </option>
              ),
            )}
          </select>
          <div className="ref-filter-chips">
            {(
              [
                ['az', t('A–Z', 'أ-ي')],
                ['favorites', t('Favoris', 'المفضلة')],
                ['recent', t('Récents', 'الأخيرة')],
                ['riad_m2t', 'RIAD M2T'],
                ['custom', t('Personnalisés', 'مخصصة')],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={provViewMode === mode ? 'chip active' : 'chip'}
                onClick={() => setProvViewMode(mode)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="ref-tax-list">
          {(() => {
            const q = provSearch.trim().toLowerCase();
            const filtered = taxonomy.providers
              .filter((prov) => {
                if (provCatFilter && prov.category_id !== provCatFilter) return false;
                if (provServiceFilter && prov.service_type !== provServiceFilter) return false;
                if (provViewMode === 'favorites' && prov.is_favorite !== 1) return false;
                if (provViewMode === 'recent' && !prov.last_used_at) return false;
                if (provViewMode === 'riad_m2t' && prov.catalog_source !== 'riad_m2t') return false;
                if (provViewMode === 'custom' && prov.catalog_source === 'riad_m2t') return false;
                if (!q) return true;
                const cat = taxonomy.categories.find((c) => c.id === prov.category_id);
                return (
                  prov.name.toLowerCase().includes(q) ||
                  (prov.service_type || '').toLowerCase().includes(q) ||
                  (prov.subcategory || '').toLowerCase().includes(q) ||
                  (prov.external_code || '').toLowerCase().includes(q) ||
                  (cat?.name_fr || '').toLowerCase().includes(q)
                );
              })
              .sort((a, b) => {
                if (provViewMode === 'recent') {
                  return String(b.last_used_at || '').localeCompare(String(a.last_used_at || ''));
                }
                if (a.is_favorite !== b.is_favorite && provViewMode === 'az') {
                  return b.is_favorite - a.is_favorite;
                }
                return a.name.localeCompare(b.name, ar ? 'ar' : 'fr');
              });

            if (filtered.length === 0) {
              return (
                <p className="hint">
                  {taxonomy.providers.length === 0
                    ? t(
                        'Aucun fournisseur enregistré. Importez le catalogue officiel RIAD M2T ou ajoutez un fournisseur manuellement.',
                        'لا يوجد أي مزود مسجل. استورد كتالوج RIAD M2T أو أضف مزوداً يدوياً.',
                      )
                    : t(
                        'Aucun fournisseur ne correspond aux filtres.',
                        'لا توجد نتائج مطابقة للبحث.',
                      )}
                </p>
              );
            }

            return filtered.map((prov) => {
              const cat = taxonomy.categories.find((c) => c.id === prov.category_id);
              const tpl = parseFieldsTemplate(prov.fields_template_json);
              const srcLabel = REF_CATALOG_SOURCE_LABELS[prov.catalog_source] || [
                prov.catalog_source,
                prov.catalog_source,
              ];
              return (
                <div key={prov.id} className="ref-tax-row">
                  <div className="ref-provider-row-main">
                    <span className="ref-provider-monogram" aria-hidden="true">
                      {prov.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <strong>{prov.name}</strong>
                      <div className="ref-provider-meta">
                        {cat && <span className="badge">{cat.name_fr}</span>}
                        {prov.service_type && <span className="badge">{prov.service_type}</span>}
                        <span className="badge">{t(srcLabel[0], srcLabel[1])}</span>
                        {tpl.length > 0 && (
                          <span className="hint">
                            {tpl.length} {t('champ(s) modèle', 'حقول نموذجية')}
                          </span>
                        )}
                        {prov.verified_at && (
                          <span className="hint">
                            · {t('Vérifié le', 'تاريخ التحقق')}{' '}
                            {String(prov.verified_at).slice(0, 10)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="row">
                    <button
                      type="button"
                      className="secondary small"
                      disabled={busy}
                      aria-label={t('Favori', 'مفضلة')}
                      onClick={() =>
                        onAction({
                          action: 'toggle_provider_favorite',
                          id: prov.id,
                          isFavorite: prov.is_favorite !== 1,
                        })
                      }
                    >
                      <Star size={15} fill={prov.is_favorite === 1 ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      className="secondary small"
                      disabled={busy}
                      onClick={() => {
                        setProvEditId(prov.id);
                        setProvName(prov.name);
                        setProvCatId(prov.category_id || '');
                        setProvSubcat(prov.subcategory || '');
                        setProvServiceType(prov.service_type || '');
                        setProvWeb(prov.website || '');
                        setProvLogo(prov.logo_url || '');
                        setProvCode(prov.external_code || '');
                        setProvSource(prov.catalog_source || 'manual');
                        setProvVerifiedAt(
                          prov.verified_at ? String(prov.verified_at).slice(0, 10) : '',
                        );
                        setProvTemplate(tpl);
                      }}
                    >
                      <Edit3 size={14} />
                      {t('Modifier', 'تعديل')}
                    </button>
                    <button
                      type="button"
                      className="secondary small"
                      disabled={busy}
                      onClick={() =>
                        onAction({
                          action: 'toggle_provider',
                          id: prov.id,
                          isActive: !prov.is_active,
                        })
                      }
                    >
                      {prov.is_active ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                      {prov.is_active ? t('Actif', 'مفعّل') : t('Désactivé', 'معطّل')}
                    </button>
                  </div>
                </div>
              );
            });
          })()}
        </div>
      </section>

      <section className="panel">
        <h2>{t('Types de contrats', 'أنواع العقود')}</h2>
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ctNameFr.trim()) return;
            await onAction({
              action: 'upsert_contract_type',
              nameFr: ctNameFr,
              nameAr: ctNameAr,
              categoryId: ctCatId || null,
            });
            setCtNameFr('');
            setCtNameAr('');
            setCtCatId('');
          }}
        >
          <label className="field">
            {t('Type de contrat (FR) *', 'نوع العقد (فرنسية) *')}
            <input
              required
              value={ctNameFr}
              onChange={(e) => setCtNameFr(e.target.value)}
              placeholder={t('Ex: Fibre optique, Abonnement pro…', 'مثلاً: الألياف البصرية…')}
            />
          </label>
          <label className="field">
            {t('Type (AR)', 'النوع (عربية)')}
            <input value={ctNameAr} onChange={(e) => setCtNameAr(e.target.value)} />
          </label>
          <label className="field">
            {t('Catégorie', 'التصنيف')}
            <select value={ctCatId} onChange={(e) => setCtCatId(e.target.value)}>
              <option value="">{t('Toutes', 'الكل')}</option>
              {taxonomy.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_fr}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="primary small" disabled={busy}>
            <Plus size={16} />
            {t('Ajouter le type', 'إضافة النوع')}
          </button>
        </form>
        {taxonomy.contractTypes.length > 0 && (
          <div className="ref-tax-list">
            {taxonomy.contractTypes.map((ct) => (
              <div key={ct.id} className="ref-tax-row">
                <strong>{ct.name_fr}</strong>
                {ct.name_ar && <span className="hint">{ct.name_ar}</span>}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <h2>{t('Champs personnalisés configurables', 'الحقول المخصصة القابلة للتعديل')}</h2>
        <p className="hint">
          {t(
            'Définissez des champs sans toucher au code (globaux, par catégorie ou par fournisseur).',
            'حدّد الحقول بلا تعديل الكود (عامة، حسب التصنيف، أو حسب المزود).',
          )}
        </p>
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!fldKey.trim() || !fldLabelFr.trim()) return;
            await onAction({
              action: 'upsert_field_def',
              scopeType: fldScopeType,
              scopeId: fldScopeType === 'global' ? '' : fldScopeId,
              fieldKey: fldKey,
              labelFr: fldLabelFr,
              labelAr: fldLabelAr,
              fieldType: fldType,
              isRequired: fldRequired,
            });
            setFldKey('');
            setFldLabelFr('');
            setFldLabelAr('');
            setFldRequired(false);
          }}
        >
          <label className="field">
            {t('Libellé (FR) *', 'اسم الحقل (فرنسية) *')}
            <input
              required
              value={fldLabelFr}
              onChange={(e) => {
                setFldLabelFr(e.target.value);
                if (!fldKey) {
                  setFldKey(
                    e.target.value
                      .normalize('NFD')
                      .replace(/[\u0300-\u036f]/g, '')
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '_')
                      .replace(/^_+|_+$/g, ''),
                  );
                }
              }}
              placeholder={t('Ex: Numéro de police, ICE, Matricule…', 'مثلاً: رقم البوليصة…')}
            />
          </label>
          <label className="field">
            {t('Clé technique (JSON) *', 'المفتاح التقني *')}
            <input
              required
              dir="ltr"
              value={fldKey}
              onChange={(e) => setFldKey(e.target.value)}
              placeholder="numero_police"
            />
          </label>
          <label className="field">
            {t('Libellé (AR)', 'الاسم (عربية)')}
            <input value={fldLabelAr} onChange={(e) => setFldLabelAr(e.target.value)} />
          </label>
          <label className="field">
            {t('Type de champ', 'نوع الحقل')}
            <select value={fldType} onChange={(e) => setFldType(e.target.value as RefFieldType)}>
              {REF_FIELD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(REF_FIELD_TYPE_LABELS[type][0], REF_FIELD_TYPE_LABELS[type][1])}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t('Portée du champ', 'نطاق الحقل')}
            <select
              value={fldScopeType}
              onChange={(e) => {
                setFldScopeType(e.target.value as 'global' | 'category' | 'provider');
                setFldScopeId('');
              }}
            >
              <option value="global">{t('Global (tous contrats)', 'عام')}</option>
              <option value="category">{t('Lié à une catégorie', 'مرتبط بتصنيف')}</option>
              <option value="provider">{t('Lié à un fournisseur', 'مرتبط بمزود')}</option>
            </select>
          </label>
          {fldScopeType === 'category' && (
            <label className="field">
              {t('Catégorie cible', 'التصنيف')}
              <select value={fldScopeId} onChange={(e) => setFldScopeId(e.target.value)}>
                <option value="">{t('Choisir…', 'اختار…')}</option>
                {taxonomy.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_fr}
                  </option>
                ))}
              </select>
            </label>
          )}
          {fldScopeType === 'provider' && (
            <label className="field">
              {t('Fournisseur cible', 'المزود')}
              <select value={fldScopeId} onChange={(e) => setFldScopeId(e.target.value)}>
                <option value="">{t('Choisir…', 'اختار…')}</option>
                {taxonomy.providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="toggle">
            <input
              type="checkbox"
              checked={fldRequired}
              onChange={(e) => setFldRequired(e.target.checked)}
            />
            {t('Champ recommandé / requis', 'حقل إجباري')}
          </label>
          <button type="submit" className="primary small" disabled={busy}>
            <Save size={16} />
            {t('Enregistrer le champ', 'حفظ الحقل')}
          </button>
        </form>

        <div className="ref-tax-list">
          {taxonomy.fieldDefinitions.map((f) => (
            <div key={f.id} className="ref-tax-row">
              <div>
                <strong>{f.label_fr}</strong>{' '}
                <code dir="ltr" className="hint">
                  {f.field_key}
                </code>{' '}
                <span className="badge">
                  {t(
                    REF_FIELD_TYPE_LABELS[f.field_type][0],
                    REF_FIELD_TYPE_LABELS[f.field_type][1],
                  )}
                </span>
              </div>
              <button
                type="button"
                className="secondary small"
                disabled={busy}
                onClick={() =>
                  onAction({
                    action: 'toggle_field_def',
                    id: f.id,
                    isActive: !f.is_active,
                  })
                }
              >
                {f.is_active ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                {f.is_active ? t('Actif', 'مفعّل') : t('Inactif', 'معطّل')}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
