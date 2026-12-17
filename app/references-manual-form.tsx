'use client';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { TaxonomyData } from './references-admin-taxonomy';
import {
  humanizeFieldKey,
  normalizeFieldKey,
  parseFieldsTemplate,
  parseJsonRecord,
  type RefContract,
  type RefProvider,
} from './lib/references-types';

type DraftField = {
  key: string;
  label: string;
  value: string;
};

export default function ReferencesManualForm({
  clientId,
  taxonomy,
  editing,
  ar,
  busy,
  onAction,
  onSaved,
  onCancel,
}: {
  clientId: string;
  taxonomy: TaxonomyData;
  editing?: RefContract | null;
  ar: boolean;
  busy: boolean;
  onAction: (body: Record<string, unknown>) => Promise<unknown>;
  onSaved: () => Promise<void>;
  onCancel?: () => void;
}) {
  const t = (fr: string, da: string) => (ar ? da : fr);

  const [categoryId, setCategoryId] = useState(editing?.category_id || '');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [subcategoryLabel, setSubcategoryLabel] = useState(editing?.subcategory_label || '');
  const [providerId, setProviderId] = useState(editing?.provider_id || '');
  const [providerLabel, setProviderLabel] = useState(editing?.provider_label || '');
  const [newProviderName, setNewProviderName] = useState('');
  const [contractTypeLabel, setContractTypeLabel] = useState(editing?.contract_type_label || '');
  const [contractName, setContractName] = useState(editing?.contract_name || '');
  const [notes, setNotes] = useState(editing?.notes || '');
  const [clientEditable, setClientEditable] = useState(Boolean(editing?.client_editable));
  const [providerQuery, setProviderQuery] = useState('');
  const [error, setError] = useState('');

  const [fields, setFields] = useState<DraftField[]>(() => {
    if (editing) {
      const vals = parseJsonRecord(editing.fields_json);
      const lbls = parseJsonRecord(editing.field_labels_json);
      const rows = Object.entries(vals).map(([k, v]) => ({
        key: k,
        label: lbls[k] || humanizeFieldKey(k),
        value: v,
      }));
      return rows.length
        ? rows
        : [{ key: 'reference_client', label: 'Référence client', value: '' }];
    }
    return [
      { key: 'reference_client', label: 'Référence client', value: '' },
      { key: 'numero_contrat', label: 'Numéro de contrat', value: '' },
    ];
  });

  const activeCategories = taxonomy.categories.filter((c) => c.is_active);
  const provSearchLower = providerQuery.trim().toLowerCase();
  const activeProviders = taxonomy.providers
    .filter((p) => {
      if (!p.is_active) return false;
      if (categoryId && p.category_id && p.category_id !== categoryId) return false;
      if (!provSearchLower) return true;
      return (
        p.name.toLowerCase().includes(provSearchLower) ||
        (p.service_type || '').toLowerCase().includes(provSearchLower) ||
        (p.subcategory || '').toLowerCase().includes(provSearchLower) ||
        (p.external_code || '').toLowerCase().includes(provSearchLower)
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name, ar ? 'ar' : 'fr'));
  const favoriteProviders = taxonomy.providers.filter((p) => p.is_active && p.is_favorite === 1);
  const recentProviders = taxonomy.providers
    .filter((p) => p.is_active && p.last_used_at)
    .sort((a, b) => String(b.last_used_at || '').localeCompare(String(a.last_used_at || '')))
    .slice(0, 6);

  function selectProvider(nextId: string) {
    setProviderId(nextId);
    setNewProviderName('');
    if (nextId === '__none__' || !nextId) {
      setProviderLabel('');
      return;
    }
    const prov: RefProvider | undefined = taxonomy.providers.find((p) => p.id === nextId);
    if (!prov) return;
    if (!categoryId && prov.category_id) setCategoryId(prov.category_id);
    if (!subcategoryLabel && prov.subcategory) setSubcategoryLabel(prov.subcategory);

    if (editing) return;
    const tpl = parseFieldsTemplate(prov.fields_template_json);
    const provDefs = taxonomy.fieldDefinitions.filter(
      (f) => f.is_active && f.scope_type === 'provider' && f.scope_id === nextId,
    );
    if (tpl.length === 0 && provDefs.length === 0) return;

    const templateRows: DraftField[] = [
      ...tpl.map((f) => ({
        key: normalizeFieldKey(f.field_key),
        label: (ar && f.label_ar ? f.label_ar : f.label_fr) || humanizeFieldKey(f.field_key),
        value: '',
      })),
      ...provDefs.map((d) => ({
        key: d.field_key,
        label: ar && d.label_ar ? d.label_ar : d.label_fr,
        value: '',
      })),
    ];

    setFields((prev) => {
      const filled = prev.filter((r) => r.value.trim());
      const merged = [...filled];
      for (const row of templateRows) {
        if (!merged.some((m) => normalizeFieldKey(m.key || m.label) === row.key)) {
          merged.push(row);
        }
      }
      return merged.length ? merged : prev;
    });
  }
  const suggestedDefs = taxonomy.fieldDefinitions.filter(
    (f) =>
      f.is_active &&
      (f.scope_type === 'global' ||
        (f.scope_type === 'category' && f.scope_id === categoryId) ||
        (f.scope_type === 'provider' && f.scope_id === providerId)),
  );

  function addFieldRow(key = '', label = '') {
    setFields((prev) => [...prev, { key, label, value: '' }]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!contractName.trim()) {
      setError(t('Saisissez un intitulé pour ce contrat.', 'دخل اسم العقد.'));
      return;
    }

    let finalCategoryId = categoryId || null;
    let finalCategoryLabel =
      activeCategories.find((c) => c.id === categoryId)?.name_fr || editing?.category_label || '';

    if (newCategoryName.trim()) {
      const createdCat: any = await onAction({
        action: 'upsert_category',
        nameFr: newCategoryName.trim(),
      });
      if (createdCat?.category?.id) {
        finalCategoryId = createdCat.category.id;
        finalCategoryLabel = createdCat.category.name_fr;
      }
    }

    let finalProviderId = providerId || null;
    let finalProviderLabel =
      providerId === '__none__'
        ? ''
        : activeProviders.find((p) => p.id === providerId)?.name || providerLabel;

    if (newProviderName.trim()) {
      const createdProv: any = await onAction({
        action: 'upsert_provider',
        name: newProviderName.trim(),
        categoryId: finalCategoryId,
        catalogSource: 'custom',
      });
      if (createdProv?.provider?.id) {
        finalProviderId = createdProv.provider.id;
        finalProviderLabel = createdProv.provider.name;
      }
    }

    const fieldsObj: Record<string, string> = {};
    const labelsObj: Record<string, string> = {};
    for (const row of fields) {
      const val = row.value.trim();
      if (!val) continue;
      const key = normalizeFieldKey(row.key || row.label);
      fieldsObj[key] = val;
      if (row.label.trim()) labelsObj[key] = row.label.trim();
    }

    await onAction({
      action: 'upsert_contract',
      id: editing?.id || undefined,
      clientId,
      categoryId: finalCategoryId,
      categoryLabel: finalCategoryLabel || 'Autres services',
      subcategoryLabel,
      providerId: finalProviderId === '__none__' ? null : finalProviderId,
      providerLabel: finalProviderLabel,
      contractTypeLabel,
      contractName: contractName.trim(),
      fields: fieldsObj,
      fieldLabels: labelsObj,
      notes,
      source: editing?.source || 'manual',
      validationStatus: 'verified',
      clientEditable,
    });
    await onSaved();
  }

  return (
    <form className="panel ref-manual-form" onSubmit={handleSubmit}>
      <div className="ref-panel-head">
        <h3>
          {editing
            ? t('Modifier la référence', 'تعديل المرجعية')
            : t('Saisie manuelle d’une référence', 'إدخال مرجعية يدوياً')}
        </h3>
        {onCancel && (
          <button type="button" className="secondary small" onClick={onCancel}>
            <X size={15} />
            {t('Fermer', 'إغلاق')}
          </button>
        )}
      </div>

      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}

      <div className="form-grid">
        <label className="field">
          {t('Catégorie', 'التصنيف')}
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setNewCategoryName('');
            }}
          >
            <option value="">{t('Choisir une catégorie…', 'اختار تصنيف…')}</option>
            {activeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {ar && c.name_ar ? `${c.name_fr} (${c.name_ar})` : c.name_fr}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          {t('Ou créer une nouvelle catégorie', 'أو إنشاء تصنيف جديد')}
          <input
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder={t('Nouvelle catégorie (facultatif)', 'تصنيف جديد (اختياري)')}
          />
        </label>

        <label className="field">
          {t('Sous-catégorie (facultatif)', 'فئة فرعية (اختياري)')}
          <input
            value={subcategoryLabel}
            onChange={(e) => setSubcategoryLabel(e.target.value)}
            placeholder={t('Ex: Basse tension, Fibre…', 'مثلاً: الألياف…')}
          />
        </label>

        <div className="field ref-provider-picker">
          <span>{t('Fournisseur / organisme', 'المزود / المؤسسة')}</span>
          <input
            type="search"
            value={providerQuery}
            onChange={(e) => setProviderQuery(e.target.value)}
            placeholder={t(
              'Filtrer par nom, code ou type de service…',
              'بحث بالاسم أو نوع الخدمة…',
            )}
          />
          <select value={providerId} onChange={(e) => selectProvider(e.target.value)}>
            <option value="__none__">{t('Aucun fournisseur prédéfini', 'بدون مزود محدد')}</option>
            {activeProviders.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.service_type ? ` · ${p.service_type}` : ''}
                {p.catalog_source === 'riad_m2t' ? ' [RIAD]' : ''}
              </option>
            ))}
          </select>
          {(favoriteProviders.length > 0 || recentProviders.length > 0) && (
            <div className="ref-quick-providers">
              {favoriteProviders.slice(0, 5).map((p) => (
                <button
                  key={`fav-${p.id}`}
                  type="button"
                  className={providerId === p.id ? 'chip active' : 'chip'}
                  onClick={() => selectProvider(p.id)}
                >
                  ★ {p.name}
                </button>
              ))}
              {recentProviders
                .filter((p) => !favoriteProviders.some((f) => f.id === p.id))
                .slice(0, 4)
                .map((p) => (
                  <button
                    key={`rec-${p.id}`}
                    type="button"
                    className={providerId === p.id ? 'chip active' : 'chip'}
                    onClick={() => selectProvider(p.id)}
                  >
                    {p.name}
                  </button>
                ))}
            </div>
          )}
        </div>

        <label className="field">
          {t('Ou créer un fournisseur', 'أو إضافة مزود جديد')}
          <input
            value={newProviderName}
            onChange={(e) => setNewProviderName(e.target.value)}
            placeholder={t('Nom du nouveau fournisseur', 'اسم المزود الجديد')}
          />
        </label>

        <label className="field">
          {t('Fournisseur libre (sans enregistrement global)', 'اسم مزود حر')}
          <input
            value={providerLabel}
            onChange={(e) => setProviderLabel(e.target.value)}
            placeholder={t('Si différent de la liste', 'إلا كان مختلف')}
          />
        </label>

        <label className="field">
          {t('Intitulé du contrat / compteur *', 'اسم العقد أو العداد *')}
          <input
            required
            value={contractName}
            onChange={(e) => setContractName(e.target.value)}
            placeholder={t(
              'Ex: Maison principale, Compteur local 2…',
              'مثلاً: الدار الرئيسية، العداد 2…',
            )}
          />
        </label>

        <label className="field">
          {t('Type de contrat (facultatif)', 'نوع العقد (اختياري)')}
          <input
            value={contractTypeLabel}
            onChange={(e) => setContractTypeLabel(e.target.value)}
            placeholder={t('Ex: Résidentiel, Entreprise…', 'مثلاً: منزلي، مهني…')}
          />
        </label>
      </div>

      <div className="ref-dynamic-fields">
        <div className="ref-panel-head">
          <strong>{t('Champs & valeurs de référence', 'الحقول وقيم المراجع')}</strong>
          <div className="row">
            {suggestedDefs.slice(0, 6).map((def) => {
              const already = fields.some((f) => normalizeFieldKey(f.key) === def.field_key);
              if (already) return null;
              return (
                <button
                  type="button"
                  key={def.id}
                  className="secondary small"
                  onClick={() =>
                    addFieldRow(def.field_key, ar && def.label_ar ? def.label_ar : def.label_fr)
                  }
                >
                  <Plus size={14} />
                  {def.label_fr}
                </button>
              );
            })}
            <button type="button" className="secondary small" onClick={() => addFieldRow('', '')}>
              <Plus size={15} />
              {t('Champ libre', 'حقل حر')}
            </button>
          </div>
        </div>

        <div className="ref-draft-fields-list">
          {fields.map((row, idx) => (
            <div className="ref-draft-field-row" key={idx}>
              <label className="field">
                {t('Nom du champ', 'اسم الحقل')}
                <input
                  value={row.label}
                  onChange={(e) => {
                    const label = e.target.value;
                    setFields((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              label,
                              key: item.key || normalizeFieldKey(label),
                            }
                          : item,
                      ),
                    );
                  }}
                  placeholder={t('Ex: N° compteur', 'مثلاً: رقم العداد')}
                />
              </label>
              <label className="field">
                {t('Valeur', 'القيمة')}
                <input
                  dir="ltr"
                  value={row.value}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFields((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, value } : item)),
                    );
                  }}
                  placeholder="123456789"
                />
              </label>
              <button
                type="button"
                className="secondary small"
                aria-label={t('Retirer ce champ', 'حذف هاد الحقل')}
                onClick={() => setFields((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <label className="field">
        {t('Notes (facultatif)', 'ملاحظات (اختياري)')}
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      </label>

      <label className="toggle">
        <input
          type="checkbox"
          checked={clientEditable}
          onChange={(e) => setClientEditable(e.target.checked)}
        />
        {t(
          'Autoriser le client à modifier ou archiver ce contrat depuis son espace',
          'السماح للزبون بتعديل أو أرشفة هاد العقد من الحساب ديالو',
        )}
      </label>

      <div className="row">
        <button type="submit" className="primary" disabled={busy}>
          <Save size={16} />
          {editing
            ? t('Enregistrer les modifications', 'حفظ التعديلات')
            : t('Enregistrer la référence', 'حفظ المرجعية')}
        </button>
      </div>
    </form>
  );
}
