'use client';
import {
  Archive,
  Check,
  Copy,
  Download,
  Edit3,
  FileText,
  Globe,
  History,
  Nfc,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  humanizeFieldKey,
  parseJsonRecord,
  type RefCategory,
  type RefClientType,
  type RefContract,
  type RefFieldDefinition,
} from '../lib/references-types';
import ReferencesQrCard from '../references-qr-card';
import ThemeToggle from '../theme-toggle';

type ClientSummary = {
  id: string;
  client_type: RefClientType;
  full_name: string;
  company_name: string;
  phone: string;
  city: string;
  account_email: string;
  status: string;
};

type ClientHistoryItem = {
  id: string;
  entity_type: string;
  action: string;
  summary: string;
  created: string;
};

export default function ReferencesClientApp({
  initialArabic = false,
}: {
  initialArabic?: boolean;
}) {
  const [ar, setAr] = useState(initialArabic);
  const [checked, setChecked] = useState(false);
  const [auth, setAuth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [client, setClient] = useState<ClientSummary | null>(null);
  const [qrToken, setQrToken] = useState('');
  const [contracts, setContracts] = useState<RefContract[]>([]);
  const [history, setHistory] = useState<ClientHistoryItem[]>([]);
  const [categories, setCategories] = useState<RefCategory[]>([]);
  const [fieldDefinitions, setFieldDefinitions] = useState<RefFieldDefinition[]>([]);

  const [tab, setTab] = useState<'list' | 'qr' | 'history'>('list');
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [showArchived, setShowArchived] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  // Auto-initialisation gratuite sans carte professionnelle
  const [initType, setInitType] = useState<RefClientType>('individual');
  const [initName, setInitName] = useState('');
  const [initCompany, setInitCompany] = useState('');
  const [initPhone, setInitPhone] = useState('');
  const [initCity, setInitCity] = useState('');

  // Édition autorisée d'un contrat
  const [editing, setEditing] = useState<RefContract | null>(null);
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editFields, setEditFields] = useState<Record<string, string>>({});

  const t = (fr: string, da: string) => (ar ? da : fr);

  useEffect(() => {
    document.documentElement.lang = ar ? 'ar' : 'fr';
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
  }, [ar]);

  async function load() {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/references');
      if (r.status === 401) {
        setAuth(false);
        setClient(null);
        return;
      }
      const b: any = await r.json();
      if (!r.ok) throw new Error(ar ? b.errorAr || b.error : b.error);
      setAuth(true);
      setClient(b.client || null);
      setQrToken(b.qr?.token || '');
      setContracts(b.contracts || []);
      setHistory(b.history || []);
      if (b.taxonomy) {
        setCategories(b.taxonomy.categories || []);
        setFieldDefinitions(b.taxonomy.fieldDefinitions || []);
      }
    } catch (e: any) {
      setError(e.message || t('Service indisponible.', 'الخدمة ما متوفراش.'));
    } finally {
      setChecked(true);
      setBusy(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const r = await fetch('/api/references');
        if (cancelled) return;
        if (r.status === 401) {
          setAuth(false);
          setClient(null);
          return;
        }
        const b: any = await r.json();
        if (cancelled) return;
        if (!r.ok) throw new Error(b.errorAr || b.error || 'Erreur');
        setAuth(true);
        setClient(b.client || null);
        setQrToken(b.qr?.token || '');
        setContracts(b.contracts || []);
        setHistory(b.history || []);
        if (b.taxonomy) {
          setCategories(b.taxonomy.categories || []);
          setFieldDefinitions(b.taxonomy.fieldDefinitions || []);
        }
      } catch (e: any) {
        if (!cancelled) setError(e.message || 'Service indisponible.');
      } finally {
        if (!cancelled) setChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function postAction(body: Record<string, unknown>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch('/api/references', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const b: any = await r.json();
      if (!r.ok) throw new Error(ar ? b.errorAr || b.error : b.error);
      return b;
    } catch (e: any) {
      setError(e.message || t('Opération impossible.', 'تعذرت العملية.'));
      throw e;
    } finally {
      setBusy(false);
    }
  }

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

  const visibleContracts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contracts.filter((c) => {
      if (!showArchived && c.status === 'archived') return false;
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
  }, [contracts, showArchived, selectedCategory, query]);

  const distinctCategories = useMemo(
    () => Array.from(new Set(contracts.map((c) => c.category_label))).filter(Boolean),
    [contracts],
  );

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

  async function copyValue(key: string, val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2000);
    } catch {}
  }

  return (
    <div className="site ref-client-shell" dir={ar ? 'rtl' : 'ltr'}>
      <header>
        <a className="brand" dir="ltr" href={'/?lang=' + (ar ? 'ar' : 'fr')}>
          <span className="brand-icon">
            <Nfc />
          </span>
          Sora<span>Link</span>
        </a>
        <div className="header-actions">
          <ThemeToggle ar={ar} />
          <button
            type="button"
            className="language"
            onClick={() => {
              const next = !ar;
              setAr(next);
              const u = new URL(window.location.href);
              u.searchParams.set('lang', next ? 'ar' : 'fr');
              window.history.replaceState(null, '', u.pathname + u.search);
            }}
          >
            <Globe size={16} />
            <span>{ar ? 'FR' : 'العربية'}</span>
          </button>
          <a className="secondary small" href={'/?app=1&lang=' + (ar ? 'ar' : 'fr')}>
            {t('Mon espace carte', 'بطاقتي الرقمية')}
          </a>
        </div>
      </header>

      <main className="section ref-main">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">
              {t('MODULE GRATUIT · PARTICULIERS & PROS', 'وحدة مجانية · للأفراد والمهنيين')}
            </span>
            <h1>{t('Mes Références', 'مراجعي')}</h1>
            <p className="muted">
              {t(
                'Conservez vos numéros de compteurs, contrats et références de facturation avec votre QR code personnel permanent.',
                'احتفظ بأرقام العدادات، العقود ومراجع الفواتير ديالك مع رمز QR شخصي دائم.',
              )}
            </p>
          </div>
          {auth && client && (
            <div className="row">
              <button
                type="button"
                className="secondary small"
                disabled={busy}
                onClick={async () => {
                  try {
                    const r = await fetch('/api/references?export=1');
                    if (!r.ok) throw new Error();
                    const blob = await r.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'mes-references-soralink.json';
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(url), 60000);
                  } catch {
                    setError(t('Exportation impossible.', 'تعذّر التصدير.'));
                  }
                }}
              >
                <Download size={15} />
                {t('Exporter JSON', 'تصدير JSON')}
              </button>
              <button
                type="button"
                className="secondary small"
                disabled={busy}
                onClick={() => void load()}
              >
                <RefreshCw size={15} />
                {t('Actualiser', 'تحديث')}
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="panel ref-notice-ok" role="status">
            {notice}
          </div>
        )}

        {!checked ? (
          <div className="empty session-loading" role="status">
            <span className="session-loading-dot" aria-hidden="true" />
            <p>{t('Chargement de votre espace Mes Références…', 'جاري تحميل فضاء مراجعي…')}</p>
          </div>
        ) : !auth ? (
          <div className="empty">
            <Shield size={42} />
            <h2>{t('Connectez-vous à votre compte SoraLink', 'دخل لحسابك فـ SoraLink')}</h2>
            <p>
              {t(
                'Gratuit pour les particuliers et les professionnels, sans avoir besoin de créer une carte de visite.',
                'مجاني للأفراد والمهنيين، بلا ما تحتاج تصايب بطاقة عمل مهنية.',
              )}
            </p>
            <div className="row">
              <a className="primary" href={'/auth?mode=login&lang=' + (ar ? 'ar' : 'fr')}>
                {t('Se connecter', 'تسجيل الدخول')}
              </a>
              <a className="secondary" href={'/auth?mode=signup&lang=' + (ar ? 'ar' : 'fr')}>
                {t('Créer un compte gratuit', 'إنشاء حساب مجاني')}
              </a>
            </div>
          </div>
        ) : !client ? (
          <section className="panel">
            <h2>{t('Activer mon dossier Mes Références', 'تفعيل ملفي فـ مراجعي')}</h2>
            <p className="hint">
              {t(
                'Aucun dossier n’est encore lié à votre adresse e-mail. Activez votre espace personnel gratuit pour obtenir immédiatement votre QR permanent.',
                'مازال ما كاين حتى ملف مرتبط بالإيميل ديالك. فعّل الفضاء المجاني ديالك باش تحصل فوراً على رمز QR الدائم.',
              )}
            </p>
            <form
              className="form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                await postAction({
                  action: 'init_self',
                  clientType: initType,
                  fullName: initName,
                  companyName: initCompany,
                  phone: initPhone,
                  city: initCity,
                });
                setNotice(
                  t(
                    'Votre dossier et votre QR permanent sont prêts.',
                    'تم إنشاء ملفك ورمز QR الدائم.',
                  ),
                );
                await load();
              }}
            >
              <label className="field">
                {t('Profil', 'النوع')}
                <select
                  value={initType}
                  onChange={(e) => setInitType(e.target.value as RefClientType)}
                >
                  <option value="individual">{t('Particulier', 'شخصي / فرد')}</option>
                  <option value="professional">{t('Professionnel', 'مهني')}</option>
                </select>
              </label>
              <label className="field">
                {t('Nom complet *', 'الاسم الكامل *')}
                <input
                  required
                  value={initName}
                  onChange={(e) => setInitName(e.target.value)}
                  placeholder={t('Votre nom et prénom', 'الاسم الكامل ديالك')}
                />
              </label>
              {initType === 'professional' && (
                <label className="field">
                  {t('Entreprise / Commerce', 'الشركة أو المحل')}
                  <input value={initCompany} onChange={(e) => setInitCompany(e.target.value)} />
                </label>
              )}
              <label className="field">
                {t('Téléphone', 'الهاتف')}
                <input dir="ltr" value={initPhone} onChange={(e) => setInitPhone(e.target.value)} />
              </label>
              <label className="field">
                {t('Ville', 'المدينة')}
                <input value={initCity} onChange={(e) => setInitCity(e.target.value)} />
              </label>
              <button type="submit" className="primary" disabled={busy}>
                <UserCheck size={16} />
                {t('Activer gratuitement', 'تفعيل مجاني')}
              </button>
            </form>
          </section>
        ) : (
          <>
            <nav
              className="row admin-tabs"
              aria-label={t('Navigation Mes Références', 'أقسام مراجعي')}
            >
              <button
                type="button"
                className={tab === 'list' ? 'primary' : 'secondary'}
                onClick={() => setTab('list')}
              >
                <FileText size={16} />
                {t('Mes références', 'مراجعي')} (
                {contracts.filter((c) => c.status === 'active').length})
              </button>
              <button
                type="button"
                className={tab === 'qr' ? 'primary' : 'secondary'}
                onClick={() => setTab('qr')}
              >
                <QrCode size={16} />
                {t('Mon QR permanent', 'رمز QR الدائم')}
              </button>
              <button
                type="button"
                className={tab === 'history' ? 'primary' : 'secondary'}
                onClick={() => setTab('history')}
              >
                <History size={16} />
                {t('Historique', 'السجل')}
              </button>
            </nav>

            {tab === 'qr' && qrToken && (
              <ReferencesQrCard token={qrToken} clientName={client.full_name} ar={ar} />
            )}

            {tab === 'history' && (
              <section className="panel">
                <h2>{t('Historique de votre dossier', 'سجل التعديلات')}</h2>
                {history.length === 0 ? (
                  <p className="hint">
                    {t('Aucune opération enregistrée.', 'لا توجد عمليات مسجلة.')}
                  </p>
                ) : (
                  history.map((h) => (
                    <div className="request" key={h.id}>
                      <div>
                        <strong>{h.summary || h.action}</strong>
                        <p className="hint">{h.entity_type}</p>
                      </div>
                      <span className="hint">
                        {new Date(h.created).toLocaleString(ar ? 'ar-MA' : 'fr-MA', {
                          timeZone: 'Africa/Casablanca',
                        })}
                      </span>
                    </div>
                  ))
                )}
              </section>
            )}

            {tab === 'list' && (
              <>
                <section className="panel ref-hero-panel">
                  <div className="ref-hero-top">
                    <div>
                      <strong>{client.full_name}</strong>
                      <p className="hint">
                        {[
                          client.client_type === 'professional'
                            ? t('Professionnel', 'مهني')
                            : t('Particulier', 'شخصي'),
                          client.company_name,
                          client.city,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="row">
                      {visibleContracts.length > 0 && (
                        <button
                          type="button"
                          className="secondary small"
                          onClick={() =>
                            copyValue(
                              'all',
                              visibleContracts
                                .map((c) => formatContractCopy(c))
                                .join('\n\n---\n\n'),
                            )
                          }
                        >
                          {copiedKey === 'all' ? <Check size={15} /> : <Copy size={15} />}
                          {copiedKey === 'all'
                            ? t('Tout copié !', 'تنسخ كلشي!')
                            : t('Copier plusieurs / tout', 'نسخ الكل')}
                        </button>
                      )}
                      <label className="toggle">
                        <input
                          type="checkbox"
                          checked={showArchived}
                          onChange={(e) => setShowArchived(e.target.checked)}
                        />
                        {t('Archivés', 'المؤرشفة')}
                      </label>
                    </div>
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
                      <div className="ref-category-chips">
                        <button
                          type="button"
                          className={
                            selectedCategory === 'all' ? 'primary small' : 'secondary small'
                          }
                          onClick={() => setSelectedCategory('all')}
                        >
                          {t('Toutes', 'الكل')}
                        </button>
                        {distinctCategories.map((cat) => (
                          <button
                            type="button"
                            key={cat}
                            className={
                              selectedCategory === cat ? 'primary small' : 'secondary small'
                            }
                            onClick={() => setSelectedCategory(cat)}
                          >
                            {ar ? categoryArByFr.get(cat) || cat : cat}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {editing && (
                  <form
                    className="panel"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await postAction({
                        action: 'update_contract',
                        id: editing.id,
                        contractName: editName,
                        fields: editFields,
                        fieldLabels: parseJsonRecord(editing.field_labels_json),
                        notes: editNotes,
                      });
                      setEditing(null);
                      setNotice(t('Référence mise à jour.', 'تم تحديث المرجعية.'));
                      await load();
                    }}
                  >
                    <div className="ref-panel-head">
                      <h3>{t('Modifier mes informations', 'تعديل المعلومات')}</h3>
                      <button
                        type="button"
                        className="secondary small"
                        onClick={() => setEditing(null)}
                      >
                        <X size={15} />
                        {t('Annuler', 'إلغاء')}
                      </button>
                    </div>
                    <label className="field">
                      {t('Intitulé du contrat *', 'اسم العقد *')}
                      <input
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    </label>
                    <div className="form-grid">
                      {Object.entries(editFields).map(([k, v]) => (
                        <label key={k} className="field">
                          {resolveFieldLabel(k, parseJsonRecord(editing.field_labels_json))}
                          <input
                            dir="ltr"
                            value={v}
                            onChange={(e) =>
                              setEditFields((prev) => ({ ...prev, [k]: e.target.value }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <label className="field">
                      {t('Notes', 'ملاحظات')}
                      <textarea
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        rows={2}
                      />
                    </label>
                    <button type="submit" className="primary small" disabled={busy}>
                      <Save size={15} />
                      {t('Enregistrer', 'حفظ')}
                    </button>
                  </form>
                )}

                {visibleContracts.length === 0 ? (
                  <div className="empty">
                    <FileText size={38} />
                    <p>
                      {contracts.length === 0
                        ? t(
                            'Aucune référence enregistrée pour l’instant. Vos futurs contrats et compteurs apparaîtront ici.',
                            'ما كاينة حتى مرجعية حالياً. العقود والعدادات ديالك غادي تبان هنا.',
                          )
                        : t('Aucun résultat correspondant.', 'ما كاينة حتى نتيجة مطابقة.')}
                    </p>
                  </div>
                ) : (
                  <section className="ref-contracts-grid">
                    {visibleContracts.map((c) => {
                      const fields = parseJsonRecord(c.fields_json);
                      const labels = parseJsonRecord(c.field_labels_json);
                      const canEdit = Number(c.client_editable) === 1;
                      return (
                        <article
                          key={c.id}
                          className={
                            'panel ref-contract-card' + (c.status === 'archived' ? ' archived' : '')
                          }
                        >
                          <div className="ref-contract-head">
                            <div>
                              <span className="badge">
                                {ar
                                  ? categoryArByFr.get(c.category_label) || c.category_label
                                  : c.category_label}
                              </span>
                              <h2>{c.contract_name}</h2>
                              {c.provider_label && <p className="hint">{c.provider_label}</p>}
                            </div>
                            <div className="row">
                              <button
                                type="button"
                                className="secondary small"
                                onClick={() => copyValue(`block-${c.id}`, formatContractCopy(c))}
                              >
                                {copiedKey === `block-${c.id}` ? (
                                  <Check size={14} />
                                ) : (
                                  <Copy size={14} />
                                )}
                                {t('Copier', 'نسخ')}
                              </button>
                              {canEdit && (
                                <>
                                  <button
                                    type="button"
                                    className="secondary small"
                                    onClick={() => {
                                      setEditing(c);
                                      setEditName(c.contract_name);
                                      setEditNotes(c.notes || '');
                                      setEditFields(parseJsonRecord(c.fields_json));
                                    }}
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className="secondary small"
                                    disabled={busy}
                                    onClick={async () => {
                                      await postAction({
                                        action: 'archive_contract',
                                        id: c.id,
                                        archived: c.status !== 'archived',
                                      });
                                      await load();
                                    }}
                                  >
                                    {c.status === 'archived' ? (
                                      <RotateCcw size={14} />
                                    ) : (
                                      <Archive size={14} />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    className="secondary small"
                                    disabled={busy}
                                    onClick={async () => {
                                      if (
                                        !confirm(
                                          t('Supprimer cette référence ?', 'حذف هاد المرجعية؟'),
                                        )
                                      )
                                        return;
                                      await postAction({ action: 'delete_contract', id: c.id });
                                      await load();
                                    }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          <dl className="ref-fields-list">
                            {Object.entries(fields).map(([k, v]) => {
                              const ck = `${c.id}:${k}`;
                              return (
                                <div className="ref-field-row" key={k}>
                                  <dt>{resolveFieldLabel(k, labels)}</dt>
                                  <dd>
                                    <span dir="ltr" className="ref-field-value">
                                      {v}
                                    </span>
                                    <button
                                      type="button"
                                      className="secondary small ref-copy-btn"
                                      aria-label={t('Copier', 'نسخ')}
                                      onClick={() => copyValue(ck, v)}
                                    >
                                      {copiedKey === ck ? <Check size={14} /> : <Copy size={14} />}
                                    </button>
                                  </dd>
                                </div>
                              );
                            })}
                          </dl>
                          {c.notes && <p className="hint ref-contract-notes">{c.notes}</p>}
                        </article>
                      );
                    })}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
