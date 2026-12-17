'use client';
import {
  Archive,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Edit3,
  FileText,
  FolderOpen,
  Globe,
  History,
  Nfc,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminSignInPath } from '../../lib/journey-links';
import {
  humanizeFieldKey,
  parseJsonRecord,
  type RefCatalogImportRecord,
  type RefClient,
  type RefClientType,
  type RefContract,
  type RefHistoryEntry,
  type RefQrToken,
} from '../../lib/references-types';
import ReferencesAdminTaxonomy, { type TaxonomyData } from '../../references-admin-taxonomy';
import ReferencesJsonImporter from '../../references-json-importer';
import ReferencesManualForm from '../../references-manual-form';
import ReferencesQrCard from '../../references-qr-card';
import ThemeToggle from '../../theme-toggle';

type AdminClientRow = RefClient & {
  qr_token?: string | null;
  qr_status?: string | null;
  contracts_count?: number;
};

type ClientDetail = {
  client: RefClient;
  qr: RefQrToken | null;
  qrHistory: RefQrToken[];
  contracts: RefContract[];
  history: RefHistoryEntry[];
  taxonomy: TaxonomyData;
};

export default function AdminReferences({ initialArabic = false }: { initialArabic?: boolean }) {
  const [ar, setAr] = useState(initialArabic);
  const [checked, setChecked] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'clients' | 'taxonomy' | 'history'>('clients');
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  const [clients, setClients] = useState<AdminClientRow[]>([]);
  const [taxonomy, setTaxonomy] = useState<TaxonomyData>({
    categories: [],
    providers: [],
    contractTypes: [],
    fieldDefinitions: [],
  });
  const [catalogImports, setCatalogImports] = useState<RefCatalogImportRecord[]>([]);
  const [globalHistory, setGlobalHistory] = useState<
    Array<RefHistoryEntry & { client_name?: string }>
  >([]);

  const [selectedClientId, setSelectedClientId] = useState('');
  const [detail, setDetail] = useState<ClientDetail | null>(null);
  const [clientTab, setClientTab] = useState<'contracts' | 'manual' | 'import' | 'qr' | 'history'>(
    'contracts',
  );
  const [editingContract, setEditingContract] = useState<RefContract | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Formulaire création dossier client
  const [createOpen, setCreateOpen] = useState(false);
  const [newType, setNewType] = useState<RefClientType>('individual');
  const [newName, setNewName] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Edition client sélectionné
  const [editClientOpen, setEditClientOpen] = useState(false);
  const [editEmail, setEditEmail] = useState('');
  const [editName, setEditName] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editType, setEditType] = useState<RefClientType>('individual');

  const t = (fr: string, da: string) => (ar ? da : fr);

  useEffect(() => {
    document.documentElement.lang = ar ? 'ar' : 'fr';
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
  }, [ar]);

  async function loadOverview(q = search, archived = includeArchived) {
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams({
        view: 'overview',
        search: q,
        includeArchived: archived ? '1' : '0',
      });
      const r = await fetch('/api/admin/references?' + params);
      if (r.status === 401 || r.status === 403) {
        setAuthorized(false);
        return;
      }
      const b: any = await r.json();
      if (!r.ok) throw new Error(ar ? b.errorAr || b.error : b.error);
      setAuthorized(true);
      setClients(b.clients || []);
      if (b.taxonomy) setTaxonomy(b.taxonomy);
      if (b.catalogImports) setCatalogImports(b.catalogImports);
    } catch (e: any) {
      setError(e.message || t('Service indisponible.', 'الخدمة ما متوفراش.'));
    } finally {
      setChecked(true);
      setBusy(false);
    }
  }

  async function loadClientDetail(clientId: string) {
    setBusy(true);
    setError('');
    try {
      const r = await fetch(
        '/api/admin/references?view=client&clientId=' + encodeURIComponent(clientId),
      );
      const b: any = await r.json();
      if (!r.ok) throw new Error(ar ? b.errorAr || b.error : b.error);
      setDetail(b as ClientDetail);
      if (b.taxonomy) setTaxonomy(b.taxonomy);
      setSelectedClientId(clientId);
      setEditName(b.client.full_name || '');
      setEditCompany(b.client.company_name || '');
      setEditPhone(b.client.phone || '');
      setEditEmail(b.client.account_email || '');
      setEditCity(b.client.city || '');
      setEditNotes(b.client.notes || '');
      setEditType(b.client.client_type || 'individual');
    } catch (e: any) {
      setError(e.message || t('Chargement impossible.', 'تعذّر التحميل.'));
    } finally {
      setBusy(false);
    }
  }

  async function loadHistory() {
    setBusy(true);
    try {
      const r = await fetch('/api/admin/references?view=history');
      const b: any = await r.json();
      if (r.ok) setGlobalHistory(b.history || []);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const params = new URLSearchParams({
          view: 'overview',
          search: '',
          includeArchived: '0',
        });
        const r = await fetch('/api/admin/references?' + params);
        if (cancelled) return;
        if (r.status === 401 || r.status === 403) {
          setAuthorized(false);
          return;
        }
        const b: any = await r.json();
        if (cancelled) return;
        if (!r.ok) throw new Error(b.errorAr || b.error || 'Erreur');
        setAuthorized(true);
        setClients(b.clients || []);
        if (b.taxonomy) setTaxonomy(b.taxonomy);
        if (b.catalogImports) setCatalogImports(b.catalogImports);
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
      const r = await fetch('/api/admin/references', {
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

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    const res: any = await postAction({
      action: 'create_client',
      clientType: newType,
      fullName: newName,
      companyName: newCompany,
      phone: newPhone,
      accountEmail: newEmail,
      city: newCity,
      notes: newNotes,
    });
    setCreateOpen(false);
    setNewName('');
    setNewCompany('');
    setNewPhone('');
    setNewEmail('');
    setNewCity('');
    setNewNotes('');
    setNotice(t('Dossier client créé avec son QR permanent.', 'تم إنشاء الملف ورمز QR الدائم.'));
    await loadOverview();
    if (res?.client?.id) await loadClientDetail(res.client.id);
  }

  async function copyValue(key: string, val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {}
  }

  return (
    <div className="site admin-workspace" dir={ar ? 'rtl' : 'ltr'}>
      <header>
        <div className="admin-brand-group">
          <a className="brand" dir="ltr" href={'/?lang=' + (ar ? 'ar' : 'fr')}>
            <span className="brand-icon">
              <Nfc />
            </span>
            Sora<span>Link</span>
          </a>
          <span className="badge">
            <Shield size={14} />
            {t('ADMINISTRATION · MES RÉFÉRENCES', 'الإدارة · مراجعي')}
          </span>
        </div>
        <div className="header-actions">
          <ThemeToggle ar={ar} />
          <button
            type="button"
            className="language"
            onClick={() => {
              const next = !ar;
              setAr(next);
              const u = new URL(location.href);
              u.searchParams.set('lang', next ? 'ar' : 'fr');
              history.replaceState(null, '', u.pathname + u.search);
            }}
          >
            <Globe size={17} />
            {ar ? 'FR' : 'العربية'}
          </button>
          <a className="secondary small" href={'/admin?lang=' + (ar ? 'ar' : 'fr')}>
            <ArrowLeft size={15} />
            {t('Cartes & commandes', 'البطاقات والطلبات')}
          </a>
        </div>
      </header>

      <main className="section">
        <span className="eyebrow">{t('MODULE AUTONOME · GRATUIT', 'وحدة مستقلة · مجانية')}</span>
        <div className="workspace-head">
          <h1>{t('Mes Références — Gestion', 'مراجعي — التدبير')}</h1>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => {
              if (selectedClientId) void loadClientDetail(selectedClientId);
              else void loadOverview();
            }}
          >
            <RefreshCw size={16} />
            {t('Actualiser', 'تحديث')}
          </button>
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
            <p>{t('Vérification de l’accès administrateur…', 'التحقق من صلاحية الإدارة…')}</p>
          </div>
        ) : !authorized ? (
          <div className="empty">
            <Shield size={44} />
            <h2>{t('Connexion administrateur requise', 'دخول الإدارة مطلوب')}</h2>
            <a className="primary" href={adminSignInPath(ar)}>
              {t('Se connecter', 'تسجيل الدخول')}
            </a>
          </div>
        ) : (
          <>
            <nav
              className="row admin-tabs"
              aria-label={t('Navigation Mes Références', 'أقسام مراجعي')}
            >
              <button
                type="button"
                className={tab === 'clients' ? 'primary' : 'secondary'}
                onClick={() => {
                  setTab('clients');
                  setSelectedClientId('');
                  setDetail(null);
                }}
              >
                <Users size={16} />
                {t('Dossiers clients', 'ملفات الزبناء')}
              </button>
              <button
                type="button"
                className={tab === 'taxonomy' ? 'primary' : 'secondary'}
                onClick={() => {
                  setTab('taxonomy');
                  setSelectedClientId('');
                  setDetail(null);
                }}
              >
                <Settings size={16} />
                {t('Catégories, fournisseurs & champs', 'التصنيفات والمزودين والحقول')}
              </button>
              <button
                type="button"
                className={tab === 'history' ? 'primary' : 'secondary'}
                onClick={() => {
                  setTab('history');
                  setSelectedClientId('');
                  setDetail(null);
                  void loadHistory();
                }}
              >
                <History size={16} />
                {t('Historique', 'سجل التعديلات')}
              </button>
            </nav>

            {tab === 'taxonomy' && (
              <ReferencesAdminTaxonomy
                taxonomy={taxonomy}
                catalogImports={catalogImports}
                ar={ar}
                busy={busy}
                onAction={async (body) => {
                  const res = await postAction(body);
                  if (body.action !== 'preview_catalog_import') {
                    await loadOverview();
                    setNotice(t('Paramètre enregistré.', 'تم الحفظ.'));
                  }
                  return res;
                }}
              />
            )}

            {tab === 'history' && (
              <section className="panel">
                <h2>{t('Historique global des opérations', 'السجل العام للعمليات')}</h2>
                {globalHistory.length === 0 ? (
                  <p className="hint">
                    {t('Aucune opération enregistrée.', 'لا توجد عمليات مسجلة.')}
                  </p>
                ) : (
                  <div className="ref-history-list">
                    {globalHistory.map((h) => (
                      <div className="request" key={h.id}>
                        <div>
                          <strong>{h.summary || h.action}</strong>
                          <p className="hint">
                            {h.client_name ? `${h.client_name} · ` : ''}
                            {h.actor_role} · {h.entity_type}
                          </p>
                        </div>
                        <span className="hint">
                          {new Date(h.created).toLocaleString(ar ? 'ar-MA' : 'fr-MA', {
                            timeZone: 'Africa/Casablanca',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === 'clients' && !detail && (
              <>
                <div className="ref-admin-toolbar">
                  <form
                    className="admin-client-search"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void loadOverview(search, includeArchived);
                    }}
                  >
                    <label className="field">
                      {t('Rechercher un dossier client', 'البحث عن ملف زبون')}
                      <div className="ref-search-input-wrap">
                        <Search size={17} />
                        <input
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder={t(
                            'Nom, société, téléphone, e-mail, ville…',
                            'الاسم، الهاتف، الإيميل…',
                          )}
                        />
                      </div>
                    </label>
                    <button type="submit" className="secondary" disabled={busy}>
                      {t('Rechercher', 'بحث')}
                    </button>
                  </form>

                  <div className="row">
                    <label className="toggle">
                      <input
                        type="checkbox"
                        checked={includeArchived}
                        onChange={(e) => {
                          setIncludeArchived(e.target.checked);
                          void loadOverview(search, e.target.checked);
                        }}
                      />
                      {t('Afficher les dossiers archivés', 'عرض الملفات المؤرشفة')}
                    </label>
                    <button
                      type="button"
                      className="primary"
                      onClick={() => setCreateOpen((v) => !v)}
                    >
                      <UserPlus size={16} />
                      {t('Nouveau dossier client', 'ملف زبون جديد')}
                    </button>
                  </div>
                </div>

                {createOpen && (
                  <form className="panel" onSubmit={handleCreateClient}>
                    <h3>{t('Créer un dossier Mes Références', 'إنشاء ملف مراجعي جديد')}</h3>
                    <div className="form-grid">
                      <label className="field">
                        {t('Type de client', 'نوع الزبون')}
                        <select
                          value={newType}
                          onChange={(e) => setNewType(e.target.value as RefClientType)}
                        >
                          <option value="individual">{t('Particulier', 'شخصي / فرد')}</option>
                          <option value="professional">{t('Professionnel', 'مهني / شركة')}</option>
                        </select>
                      </label>
                      <label className="field">
                        {t('Nom complet *', 'الاسم الكامل *')}
                        <input
                          required
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        {t('Société / activité (si pro)', 'الشركة أو النشاط')}
                        <input value={newCompany} onChange={(e) => setNewCompany(e.target.value)} />
                      </label>
                      <label className="field">
                        {t('Téléphone', 'الهاتف')}
                        <input
                          dir="ltr"
                          value={newPhone}
                          onChange={(e) => setNewPhone(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        {t('E-mail compte SoraLink (pour accès client)', 'إيميل حساب SoraLink')}
                        <input
                          dir="ltr"
                          type="email"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        {t('Ville', 'المدينة')}
                        <input value={newCity} onChange={(e) => setNewCity(e.target.value)} />
                      </label>
                    </div>
                    <label className="field">
                      {t('Notes internes', 'ملاحظات داخلية')}
                      <textarea
                        value={newNotes}
                        onChange={(e) => setNewNotes(e.target.value)}
                        rows={2}
                      />
                    </label>
                    <div className="row">
                      <button type="submit" className="primary" disabled={busy}>
                        <Plus size={16} />
                        {t('Créer le dossier et le QR permanent', 'إنشاء الملف والرمز الدائم')}
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setCreateOpen(false)}
                      >
                        {t('Annuler', 'إلغاء')}
                      </button>
                    </div>
                  </form>
                )}

                <div className="ref-clients-list">
                  {clients.map((c) => (
                    <article className="panel ref-client-row" key={c.id}>
                      <div>
                        <div className="row">
                          <strong>{c.full_name}</strong>
                          <span className="badge">
                            {c.client_type === 'professional'
                              ? t('Professionnel', 'مهني')
                              : t('Particulier', 'شخصي')}
                          </span>
                          <span className="badge">
                            {c.contracts_count || 0} {t('contrat(s)', 'عقد')}
                          </span>
                          {c.owner ? (
                            <span className="badge">{t('Compte lié', 'حساب مرتبط')}</span>
                          ) : (
                            <span className="badge">{t('Sans compte lié', 'غير مرتبط بحساب')}</span>
                          )}
                        </div>
                        <p className="hint">
                          {[c.company_name, c.phone, c.account_email, c.city]
                            .filter(Boolean)
                            .join(' · ') ||
                            t('Aucune coordonnée complémentaire', 'بدون تفاصيل إضافية')}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="primary small"
                        onClick={() => {
                          setClientTab('contracts');
                          setEditingContract(null);
                          void loadClientDetail(c.id);
                        }}
                      >
                        <FolderOpen size={15} />
                        {t('Ouvrir le dossier', 'فتح الملف')}
                      </button>
                    </article>
                  ))}
                  {clients.length === 0 && (
                    <div className="empty">
                      <Users size={38} />
                      <p>
                        {t(
                          'Aucun dossier client trouvé. Créez le premier dossier ci-dessus.',
                          'لا يوجد أي ملف زبون. أنشئ أول ملف من الأعلى.',
                        )}
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}

            {tab === 'clients' && detail && (
              <div className="ref-dossier-view">
                <div className="ref-panel-head">
                  <button
                    type="button"
                    className="secondary small"
                    onClick={() => {
                      setSelectedClientId('');
                      setDetail(null);
                      void loadOverview();
                    }}
                  >
                    <ArrowLeft size={15} />
                    {t('Tous les clients', 'جميع الزبناء')}
                  </button>
                  <div className="row">
                    <a
                      className="secondary small"
                      href={`/api/admin/references?view=export&clientId=${encodeURIComponent(detail.client.id)}&download=1`}
                    >
                      <Download size={15} />
                      {t('Exporter JSON', 'تصدير JSON')}
                    </a>
                    <button
                      type="button"
                      className="secondary small"
                      onClick={() => setEditClientOpen((v) => !v)}
                    >
                      <Edit3 size={15} />
                      {t('Modifier la fiche client', 'تعديل بيانات الزبون')}
                    </button>
                  </div>
                </div>

                <section className="panel">
                  <div className="row">
                    <h2>{detail.client.full_name}</h2>
                    <span className="badge">
                      {detail.client.client_type === 'professional'
                        ? t('Professionnel', 'مهني')
                        : t('Particulier', 'شخصي')}
                    </span>
                    {detail.client.owner && (
                      <span className="badge">
                        {t('Compte SoraLink connecté', 'مرتبط بحساب SoraLink')}
                      </span>
                    )}
                  </div>
                  <p className="hint">
                    {[
                      detail.client.company_name,
                      detail.client.phone,
                      detail.client.account_email,
                      detail.client.city,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </section>

                {editClientOpen && (
                  <form
                    className="panel"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await postAction({
                        action: 'update_client',
                        clientId: detail.client.id,
                        clientType: editType,
                        fullName: editName,
                        companyName: editCompany,
                        phone: editPhone,
                        accountEmail: editEmail,
                        city: editCity,
                        notes: editNotes,
                        status: detail.client.status,
                      });
                      setEditClientOpen(false);
                      setNotice(t('Dossier client mis à jour.', 'تم تحديث بيانات الزبون.'));
                      await loadClientDetail(detail.client.id);
                    }}
                  >
                    <h3>
                      {t('Informations du client & association SoraLink', 'بيانات الزبون والربط')}
                    </h3>
                    <div className="form-grid">
                      <label className="field">
                        {t('Type', 'النوع')}
                        <select
                          value={editType}
                          onChange={(e) => setEditType(e.target.value as RefClientType)}
                        >
                          <option value="individual">{t('Particulier', 'شخصي')}</option>
                          <option value="professional">{t('Professionnel', 'مهني')}</option>
                        </select>
                      </label>
                      <label className="field">
                        {t('Nom complet *', 'الاسم الكامل *')}
                        <input
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        {t('Société', 'الشركة')}
                        <input
                          value={editCompany}
                          onChange={(e) => setEditCompany(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        {t('Téléphone', 'الهاتف')}
                        <input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
                      </label>
                      <label className="field">
                        {t('E-mail compte SoraLink', 'إيميل حساب SoraLink')}
                        <input
                          dir="ltr"
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        {t('Ville', 'المدينة')}
                        <input value={editCity} onChange={(e) => setEditCity(e.target.value)} />
                      </label>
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
                      {t('Enregistrer', 'حفظ')}
                    </button>
                  </form>
                )}

                <nav className="row admin-tabs" aria-label={t('Onglets dossier', 'أقسام الملف')}>
                  {[
                    ['contracts', `${t('Références', 'المراجع')} (${detail.contracts.length})`],
                    ['manual', t('+ Saisie manuelle', '+ إدخال يدوي')],
                    ['import', t('Importer JSON Gemini', 'استيراد JSON Gemini')],
                    ['qr', t('QR permanent', 'رمز QR الدائم')],
                    ['history', `${t('Historique', 'السجل')} (${detail.history.length})`],
                  ].map(([key, label]) => (
                    <button
                      type="button"
                      key={key}
                      className={clientTab === key ? 'primary' : 'secondary'}
                      onClick={() => {
                        setEditingContract(null);
                        setClientTab(key as typeof clientTab);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </nav>

                {clientTab === 'contracts' && (
                  <>
                    {editingContract && (
                      <ReferencesManualForm
                        clientId={detail.client.id}
                        taxonomy={taxonomy}
                        editing={editingContract}
                        ar={ar}
                        busy={busy}
                        onAction={postAction}
                        onCancel={() => setEditingContract(null)}
                        onSaved={async () => {
                          setEditingContract(null);
                          setNotice(t('Contrat mis à jour.', 'تم تحديث العقد.'));
                          await loadClientDetail(detail.client.id);
                        }}
                      />
                    )}
                    <div className="ref-contracts-grid">
                      {detail.contracts.map((c) => {
                        const fields = parseJsonRecord(c.fields_json);
                        const labels = parseJsonRecord(c.field_labels_json);
                        return (
                          <article
                            key={c.id}
                            className={
                              'panel ref-contract-card' +
                              (c.status === 'archived' ? ' archived' : '')
                            }
                          >
                            <div className="ref-contract-head">
                              <div>
                                <div className="row">
                                  <span className="badge">{c.category_label}</span>
                                  {c.status === 'archived' && (
                                    <span className="badge">{t('Archivé', 'مؤرشف')}</span>
                                  )}
                                  {c.validation_status === 'to_review' && (
                                    <span className="badge ref-badge-warn">
                                      {t('À vérifier', 'للمراجعة')}
                                    </span>
                                  )}
                                </div>
                                <h3>{c.contract_name}</h3>
                                {c.provider_label && <p className="hint">{c.provider_label}</p>}
                              </div>
                              <div className="row">
                                <button
                                  type="button"
                                  className="secondary small"
                                  onClick={() => {
                                    setEditingContract(c);
                                  }}
                                >
                                  <Edit3 size={14} />
                                  {t('Modifier', 'تعديل')}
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
                                    await loadClientDetail(detail.client.id);
                                  }}
                                >
                                  {c.status === 'archived' ? (
                                    <RotateCcw size={14} />
                                  ) : (
                                    <Archive size={14} />
                                  )}
                                  {c.status === 'archived'
                                    ? t('Restaurer', 'استرجاع')
                                    : t('Archiver', 'أرشفة')}
                                </button>
                                <button
                                  type="button"
                                  className="secondary small"
                                  disabled={busy}
                                  onClick={async () => {
                                    if (
                                      !confirm(
                                        t(
                                          'Supprimer définitivement ce contrat ?',
                                          'حذف هاد العقد نهائياً؟',
                                        ),
                                      )
                                    )
                                      return;
                                    await postAction({ action: 'delete_contract', id: c.id });
                                    await loadClientDetail(detail.client.id);
                                  }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>

                            <dl className="ref-fields-list">
                              {Object.entries(fields).map(([k, v]) => {
                                const ck = `${c.id}:${k}`;
                                return (
                                  <div className="ref-field-row" key={k}>
                                    <dt>{labels[k] || humanizeFieldKey(k)}</dt>
                                    <dd>
                                      <span dir="ltr" className="ref-field-value">
                                        {v}
                                      </span>
                                      <button
                                        type="button"
                                        className="secondary small ref-copy-btn"
                                        onClick={() => copyValue(ck, v)}
                                      >
                                        {copiedKey === ck ? (
                                          <Check size={14} />
                                        ) : (
                                          <Copy size={14} />
                                        )}
                                      </button>
                                    </dd>
                                  </div>
                                );
                              })}
                            </dl>
                          </article>
                        );
                      })}
                      {detail.contracts.length === 0 && (
                        <div className="empty">
                          <FileText size={36} />
                          <p>
                            {t(
                              'Aucune référence enregistrée. Utilisez « Saisie manuelle » ou « Importer JSON Gemini ».',
                              'ما كاينة حتى مرجعية. استعمل الإدخال اليدوي أو استيراد JSON.',
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {clientTab === 'manual' && (
                  <ReferencesManualForm
                    clientId={detail.client.id}
                    taxonomy={taxonomy}
                    ar={ar}
                    busy={busy}
                    onAction={postAction}
                    onSaved={async () => {
                      setClientTab('contracts');
                      setNotice(t('Référence enregistrée.', 'تم حفظ المرجعية.'));
                      await loadClientDetail(detail.client.id);
                    }}
                  />
                )}

                {clientTab === 'import' && (
                  <ReferencesJsonImporter
                    clientId={detail.client.id}
                    taxonomy={taxonomy}
                    ar={ar}
                    busy={busy}
                    onAction={postAction}
                    onImported={async () => {
                      await loadClientDetail(detail.client.id);
                    }}
                  />
                )}

                {clientTab === 'qr' && (
                  <>
                    {detail.qr ? (
                      <ReferencesQrCard
                        token={detail.qr.token}
                        clientName={detail.client.full_name}
                        ar={ar}
                        admin
                        busy={busy}
                        onRevoke={async (reason, regenerate) => {
                          await postAction({
                            action: 'revoke_qr',
                            clientId: detail.client.id,
                            reason,
                            regenerate,
                          });
                          setNotice(
                            regenerate
                              ? t(
                                  'Ancien QR révoqué et nouveau QR généré.',
                                  'تم إلغاء الرمز القديم وإنشاء جديد.',
                                )
                              : t('QR désactivé.', 'تم تعطيل الرمز.'),
                          );
                          await loadClientDetail(detail.client.id);
                        }}
                      />
                    ) : (
                      <div className="empty">
                        <p>
                          {t('Aucun QR actif pour ce dossier.', 'لا يوجد رمز QR مفعل لهذا الملف.')}
                        </p>
                        <button
                          type="button"
                          className="primary"
                          disabled={busy}
                          onClick={async () => {
                            await postAction({ action: 'ensure_qr', clientId: detail.client.id });
                            await loadClientDetail(detail.client.id);
                          }}
                        >
                          {t('Générer le QR permanent', 'إنشاء رمز QR دائم')}
                        </button>
                      </div>
                    )}
                  </>
                )}

                {clientTab === 'history' && (
                  <section className="panel">
                    {detail.history.length === 0 ? (
                      <p className="hint">{t('Aucun historique.', 'لا يوجد سجل.')}</p>
                    ) : (
                      detail.history.map((h) => (
                        <div className="request" key={h.id}>
                          <div>
                            <strong>{h.summary || h.action}</strong>
                            <p className="hint">
                              {h.actor_role} · {h.entity_type}
                            </p>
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
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
