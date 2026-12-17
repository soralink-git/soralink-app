'use client';
import { Check, Copy, FileText, Globe, Search, ShieldOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  humanizeFieldKey,
  parseJsonRecord,
  type RefCategory,
  type RefClientType,
  type RefContract,
  type RefFieldDefinition,
} from '../../lib/references-types';
import ThemeToggle from '../../theme-toggle';

export default function ReadOnlyReferencesView({
  found,
  client,
  contracts,
  fieldDefinitions,
  categories,
  initialArabic = false,
}: {
  found: boolean;
  client?: {
    fullName: string;
    companyName: string;
    clientType: RefClientType;
    city: string;
  };
  contracts: RefContract[];
  fieldDefinitions: RefFieldDefinition[];
  categories: RefCategory[];
  initialArabic?: boolean;
}) {
  const [ar, setAr] = useState(initialArabic);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [copiedId, setCopiedId] = useState('');
  const t = (fr: string, da: string) => (ar ? da : fr);

  const labelByKey = useMemo(() => {
    const map = new Map<string, { fr: string; ar: string }>();
    for (const def of fieldDefinitions) {
      map.set(def.field_key, { fr: def.label_fr, ar: def.label_ar || def.label_fr });
    }
    return map;
  }, [fieldDefinitions]);

  const categoryArByFr = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      if (cat.name_ar) map.set(cat.name_fr, cat.name_ar);
    }
    return map;
  }, [categories]);

  const distinctCategories = useMemo(() => {
    return Array.from(new Set(contracts.map((c) => c.category_label))).filter(Boolean);
  }, [contracts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contracts.filter((c) => {
      if (selectedCategory !== 'all' && c.category_label !== selectedCategory) return false;
      if (!q) return true;
      const hay = [
        c.category_label,
        c.provider_label,
        c.contract_name,
        c.contract_type_label,
        c.fields_json,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [contracts, query, selectedCategory]);

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? '' : prev)), 2000);
    } catch {}
  }

  function resolveFieldLabel(key: string, contractLabels: Record<string, string>) {
    if (contractLabels[key]) return contractLabels[key];
    const def = labelByKey.get(key);
    if (def) return ar ? def.ar : def.fr;
    return humanizeFieldKey(key);
  }

  function formatContractCopy(c: RefContract) {
    const fields = parseJsonRecord(c.fields_json);
    const labels = parseJsonRecord(c.field_labels_json);
    const header = [c.category_label, c.provider_label, c.contract_name]
      .filter(Boolean)
      .join(' · ');
    const lines = Object.entries(fields).map(([k, v]) => `${resolveFieldLabel(k, labels)} : ${v}`);
    return [header, ...lines].join('\n');
  }

  return (
    <div className="site ref-public-shell" dir={ar ? 'rtl' : 'ltr'}>
      <header>
        <span className="brand" dir="ltr">
          <span className="brand-icon">
            <FileText size={20} />
          </span>
          Sora<span>Link</span>
        </span>
        <div className="header-actions">
          <ThemeToggle ar={ar} />
          <button
            type="button"
            className="language"
            onClick={() => {
              const next = !ar;
              setAr(next);
              document.documentElement.lang = next ? 'ar' : 'fr';
              document.documentElement.dir = next ? 'rtl' : 'ltr';
            }}
          >
            <Globe size={16} />
            <span>{ar ? 'FR' : 'العربية'}</span>
          </button>
        </div>
      </header>

      <main className="section ref-main">
        {!found || !client ? (
          <div className="empty">
            <ShieldOff size={42} />
            <h1>{t('QR Mes Références indisponible', 'رمز QR للمراجع غير متوفر')}</h1>
            <p>
              {t(
                'Ce lien est invalide, désactivé ou a été révoqué par son propriétaire.',
                'هاد الرابط غير صالح، موقوف، ولا تم إلغاؤه من طرف مولاه.',
              )}
            </p>
          </div>
        ) : (
          <>
            <section className="panel ref-hero-panel">
              <div className="ref-hero-top">
                <div>
                  <span className="eyebrow">
                    {t('MES RÉFÉRENCES · LECTURE SEULE', 'مراجعي · للعرض فقط')}
                  </span>
                  <h1>{client.fullName}</h1>
                  <p className="muted">
                    {[
                      client.clientType === 'professional'
                        ? t('Professionnel', 'مهني')
                        : t('Particulier', 'شخصي'),
                      client.companyName,
                      client.city,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                {filtered.length > 0 && (
                  <button
                    type="button"
                    className="secondary small"
                    onClick={() =>
                      copyText(
                        'all',
                        filtered.map((c) => formatContractCopy(c)).join('\n\n---\n\n'),
                      )
                    }
                  >
                    {copiedId === 'all' ? <Check size={16} /> : <Copy size={16} />}
                    {copiedId === 'all'
                      ? t('Tout copié !', 'تنسخ كلشي!')
                      : t('Tout copier', 'نسخ الكل')}
                  </button>
                )}
              </div>

              <div className="ref-filter-bar">
                <label className="field ref-search-field">
                  <span className="sr-only">{t('Rechercher', 'بحث')}</span>
                  <div className="ref-search-input-wrap">
                    <Search size={17} aria-hidden="true" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={t(
                        'Rechercher un compteur, contrat, fournisseur…',
                        'قلّب على رقم العداد، العقد، المزود…',
                      )}
                    />
                  </div>
                </label>
                {distinctCategories.length > 1 && (
                  <div className="ref-category-chips" role="tablist">
                    <button
                      type="button"
                      className={selectedCategory === 'all' ? 'primary small' : 'secondary small'}
                      onClick={() => setSelectedCategory('all')}
                    >
                      {t('Toutes', 'الكل')} ({contracts.length})
                    </button>
                    {distinctCategories.map((cat) => (
                      <button
                        type="button"
                        key={cat}
                        className={selectedCategory === cat ? 'primary small' : 'secondary small'}
                        onClick={() => setSelectedCategory(cat)}
                      >
                        {ar ? categoryArByFr.get(cat) || cat : cat}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {filtered.length === 0 ? (
              <div className="empty">
                <FileText size={36} />
                <p>
                  {contracts.length === 0
                    ? t(
                        'Aucune référence enregistrée pour le moment.',
                        'ما كاينة حتى مرجعية مسجلة حالياً.',
                      )
                    : t('Aucun résultat pour cette recherche.', 'ما لقينا حتى نتيجة لهاد البحث.')}
                </p>
              </div>
            ) : (
              <section className="ref-contracts-grid">
                {filtered.map((contract) => {
                  const fields = parseJsonRecord(contract.fields_json);
                  const labels = parseJsonRecord(contract.field_labels_json);
                  const entries = Object.entries(fields);
                  return (
                    <article className="panel ref-contract-card" key={contract.id}>
                      <div className="ref-contract-head">
                        <div>
                          <span className="badge">
                            {ar
                              ? categoryArByFr.get(contract.category_label) ||
                                contract.category_label
                              : contract.category_label}
                            {contract.subcategory_label ? ` · ${contract.subcategory_label}` : ''}
                          </span>
                          <h2>{contract.contract_name}</h2>
                          {(contract.provider_label || contract.contract_type_label) && (
                            <p className="hint">
                              {[contract.provider_label, contract.contract_type_label]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          className="secondary small"
                          onClick={() =>
                            copyText(`contract-${contract.id}`, formatContractCopy(contract))
                          }
                        >
                          {copiedId === `contract-${contract.id}` ? (
                            <Check size={15} />
                          ) : (
                            <Copy size={15} />
                          )}
                          {copiedId === `contract-${contract.id}`
                            ? t('Copié', 'تنسخ')
                            : t('Copier le bloc', 'نسخ العقد')}
                        </button>
                      </div>

                      <dl className="ref-fields-list">
                        {entries.map(([key, value]) => {
                          const copyKey = `${contract.id}:${key}`;
                          return (
                            <div className="ref-field-row" key={key}>
                              <dt>{resolveFieldLabel(key, labels)}</dt>
                              <dd>
                                <span dir="ltr" className="ref-field-value">
                                  {value}
                                </span>
                                <button
                                  type="button"
                                  className="secondary small ref-copy-btn"
                                  aria-label={t('Copier', 'نسخ')}
                                  onClick={() => copyText(copyKey, value)}
                                >
                                  {copiedId === copyKey ? <Check size={15} /> : <Copy size={15} />}
                                </button>
                              </dd>
                            </div>
                          );
                        })}
                      </dl>

                      {contract.notes && (
                        <p className="hint ref-contract-notes">{contract.notes}</p>
                      )}
                    </article>
                  );
                })}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
