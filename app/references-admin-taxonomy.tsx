'use client';
import { Plus, Save, ToggleLeft, ToggleRight } from 'lucide-react';
import { useState } from 'react';
import {
  REF_FIELD_TYPES,
  REF_FIELD_TYPE_LABELS,
  type RefCategory,
  type RefContractType,
  type RefFieldDefinition,
  type RefFieldType,
  type RefProvider,
} from './lib/references-types';

export type TaxonomyData = {
  categories: RefCategory[];
  providers: RefProvider[];
  contractTypes: RefContractType[];
  fieldDefinitions: RefFieldDefinition[];
};

export default function ReferencesAdminTaxonomy({
  taxonomy,
  ar,
  busy,
  onAction,
}: {
  taxonomy: TaxonomyData;
  ar: boolean;
  busy: boolean;
  onAction: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const t = (fr: string, da: string) => (ar ? da : fr);

  const [catNameFr, setCatNameFr] = useState('');
  const [catNameAr, setCatNameAr] = useState('');
  const [catParentId, setCatParentId] = useState('');

  const [provName, setProvName] = useState('');
  const [provCatId, setProvCatId] = useState('');
  const [provWeb, setProvWeb] = useState('');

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

      <section className="panel">
        <h2>{t('Fournisseurs & organismes', 'المزودون والمؤسسات')}</h2>
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!provName.trim()) return;
            await onAction({
              action: 'upsert_provider',
              name: provName,
              categoryId: provCatId || null,
              website: provWeb,
            });
            setProvName('');
            setProvCatId('');
            setProvWeb('');
          }}
        >
          <label className="field">
            {t('Nom du fournisseur / organisme *', 'اسم المزود أو المؤسسة *')}
            <input
              required
              value={provName}
              onChange={(e) => setProvName(e.target.value)}
              placeholder={t(
                'Ex: ONEE, Maroc Telecom, DGI…',
                'مثلاً: المكتب الوطني، اتصالات المغرب…',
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
            {t('Site web (facultatif)', 'الموقع (اختياري)')}
            <input
              dir="ltr"
              value={provWeb}
              onChange={(e) => setProvWeb(e.target.value)}
              placeholder="https://..."
            />
          </label>
          <button type="submit" className="primary small" disabled={busy}>
            <Plus size={16} />
            {t('Ajouter le fournisseur', 'إضافة المزود')}
          </button>
        </form>

        <div className="ref-tax-list">
          {taxonomy.providers.length === 0 ? (
            <p className="hint">
              {t(
                'Aucun fournisseur enregistré. Vous pouvez en créer ici ou lors d’une saisie / importation.',
                'ما كاين حتى مزود مسجل دابا. تقدر تزيدو هنا أو أثناء الإدخال.',
              )}
            </p>
          ) : (
            taxonomy.providers.map((prov) => {
              const cat = taxonomy.categories.find((c) => c.id === prov.category_id);
              return (
                <div key={prov.id} className="ref-tax-row">
                  <div>
                    <strong>{prov.name}</strong>
                    {cat && <span className="hint"> · {cat.name_fr}</span>}
                  </div>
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
              );
            })
          )}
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
