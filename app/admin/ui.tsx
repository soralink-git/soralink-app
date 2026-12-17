'use client';
import { profileName } from '../lib/profile-identity';
import AdminClientEditor from '../admin-client-editor';
import PaymentReceiptUpload from '../payment-receipt-upload';
import { managementRevision } from '../lib/client-access-config';
import { isPlatformPlan } from '../lib/offers';
import ThemeToggle from '../theme-toggle';
import SiteFooter from '../site-footer';
import AdminDesignEditor from '../admin-design-editor';
import CatalogRightsEditor from '../catalog-rights-editor';
import { useEffect, useRef, useState } from 'react';
import LoadMore from '../load-more';
import { thrownMessage } from '../lib/response-error';
import { appendUnique } from '../lib/pagination';
import { offerLabel, adminSignInPath } from '../lib/journey-links';
import { failureMessage, responseErrorMessage } from '../lib/response-error';
import { Nfc, Users, Package, Clock, RefreshCw, Shield, Globe } from 'lucide-react';
const statuses: any = {
  pending: 'En attente / فانتظار الأداء',
  paid: 'Paiement confirmé / تخلّص',
  design: 'Visuel à valider / التصميم',
  production: 'En fabrication / فالتحضير',
  ready: 'Prête / واجدة',
  shipped: 'Expédiée / تسيفطات',
  delivered: 'Remise / تسلّمات',
  cancelled: 'Annulée / تلغات',
};
export default function Admin({ initialArabic = false }: { initialArabic?: boolean }) {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(''),
    [checked, setChecked] = useState(false),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState('clients'),
    [search, setSearch] = useState(''),
    [success, setSuccess] = useState(''),
    [designId, setDesignId] = useState(''),
    [designDirty, setDesignDirty] = useState(false),
    [ar, setAr] = useState(initialArabic);
  const t = (fr: string, darija: string) => (ar ? darija : fr);
  useEffect(() => {
    setAr(new URLSearchParams(location.search).get('lang') === 'ar');
  }, []);
  useEffect(() => {
    document.documentElement.lang = ar ? 'ar' : 'fr';
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
  }, [ar]);
  const activeSearch = useRef('');
  const loadEpoch = useRef(0);
  const loading = useRef(false);
  async function load(
    options: { section?: 'profiles' | 'orders' | 'audit'; cursor?: string; search?: string } = {},
  ) {
    const epoch = ++loadEpoch.current;
    const requestedSearch = options.search ?? activeSearch.current;
    loading.current = true;
    setBusy(true);
    try {
      const query = new URLSearchParams({ search: requestedSearch });
      if (options.section) query.set('section', options.section);
      if (options.cursor) query.set('cursor', options.cursor);
      const r = await fetch('/api/admin?' + query);
      const b: any = await r.json();
      if (epoch !== loadEpoch.current) return;
      if (r.status === 401 || r.status === 403) {
        setData(null);
        setError('');
        return;
      }
      if (!r.ok)
        throw new Error(
          failureMessage(b, ar, {
            fr: 'Chargement impossible. Réessayez.',
            ar: 'الخدمة ما متوفراش. عاود جرّب.',
          }),
        );
      activeSearch.current = requestedSearch;
      setData((current: any) => {
        if (!options.section || !current) return { ...b, search: requestedSearch };
        const section = options.section;
        return {
          ...current,
          stats: b.stats,
          [section]: appendUnique(current[section], b[section]),
          pages: { ...current.pages, [section]: b.pages[section] },
        };
      });
      setError('');
    } catch (e: any) {
      if (epoch === loadEpoch.current)
        setError(
          thrownMessage(e, ar, {
            fr: 'Chargement impossible. Réessayez.',
            ar: 'ما قدرناش نحمّلو المعلومات. عاود جرّب.',
          }),
        );
    } finally {
      if (epoch === loadEpoch.current) {
        setChecked(true);
        loading.current = false;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const urlTab = new URLSearchParams(window.location.search).get('tab');
        const savedTab = localStorage.getItem('soralink_admin_tab');
        const candidate = urlTab || savedTab;
        if (candidate && ['clients', 'orders', 'audit'].includes(candidate)) {
          setTab(candidate);
        }
      } catch {}
    }
    load();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('soralink_admin_tab', tab);
      const url = new URL(window.location.href);
      if (url.searchParams.get('tab') !== tab) {
        url.searchParams.set('tab', tab);
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch {}
  }, [tab]);
  function leaveDesign() {
    if (
      designDirty &&
      !confirm(
        t(
          'Fermer sans enregistrer les réglages de présentation ?',
          'تسدّ بلا ما تسجّل إعدادات المظهر؟',
        ),
      )
    )
      return false;
    setDesignId('');
    setDesignDirty(false);
    return true;
  }
  async function save(body: any) {
    if (!leaveDesign()) return;
    setBusy(true);
    setSuccess('');
    setError('');
    try {
      const r = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!r.ok)
        throw new Error(
          await responseErrorMessage(r, ar, {
            fr: 'Modification impossible. Réessayez.',
            ar: 'الخدمة ما متوفراش. عاود جرّب.',
          }),
        );
      await load();
      setSuccess(t('Modification enregistrée.', 'تسجّل التغيير.'));
    } catch (e: any) {
      setError(
        thrownMessage(e, ar, {
          fr: 'Enregistrement impossible. Réessayez.',
          ar: 'ما تسجّلوش التغيير. عاود جرّب.',
        }),
      );
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    if (!leaveDesign()) return;
    setBusy(true);
    try {
      const r = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
      if (!r.ok)
        throw new Error(t('Déconnexion impossible. Réessayez.', 'ما تخرجش الحساب. عاود حاول.'));
      location.assign(adminSignInPath(ar));
    } catch (e: any) {
      setError(
        thrownMessage(e, ar, {
          fr: 'Déconnexion impossible. Réessayez.',
          ar: 'ما تخرجش الحساب. عاود حاول.',
        }),
      );
    } finally {
      setBusy(false);
    }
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
            {t('ADMINISTRATION', 'الإدارة')}
          </span>
        </div>
        <div className="header-actions">
          <ThemeToggle ar={ar} />
          <button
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
            {ar ? 'Français' : 'العربية'}
          </button>
          <a className="secondary small" href={'/?lang=' + (ar ? 'ar' : 'fr')}>
            {t('Accueil', 'الرئيسية')}
          </a>
          <button className="secondary small" disabled={busy} onClick={logout}>
            {t('Se déconnecter', 'خرج من الحساب')}
          </button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="section">
        <span className="eyebrow">{t('SORALINK / GESTION', 'SoraLink / التسيير')}</span>
        <div className="workspace-head">
          <h1>{t('Administration', 'الإدارة')}</h1>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              if (leaveDesign()) void load();
            }}
          >
            <RefreshCw size={16} />
            {t('Actualiser', 'حدّث')}
          </button>
        </div>
        <p className="muted">
          {t(
            'Gestion de la plateforme · accès indépendant des cartes et des abonnements clients.',
            'تسيير المنصة · ولوج مستقل على كارطات واشتراكات الزبناء.',
          )}
        </p>
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        {success && (
          <p className="admin-success" role="status">
            {success}
          </p>
        )}
        {!checked ? (
          <div className="empty session-loading" role="status">
            <span className="session-loading-dot" aria-hidden="true" />
            <p>{t('Chargement de l’administration…', 'كنحمّلو الإدارة…')}</p>
          </div>
        ) : !data ? (
          <div className="empty">
            <Shield size={44} />
            <h2>{t('Connexion administrateur', 'دخول الإدارة')}</h2>
            <p>
              {t(
                'Utilisez le compte SoraLink vérifié autorisé pour l’administration.',
                'استعمل الحساب المؤكد والمسموح ليه بإدارة SoraLink.',
              )}
            </p>
            <a className="primary" target="_top" href={adminSignInPath(ar)}>
              {t('Se connecter', 'دخل للحساب')}
            </a>
          </div>
        ) : (
          <>
            <div className="admin-stats">
              <div className="panel">
                <Users />
                <b>{data.stats.clients}</b>
                <span>{t('Clients', 'الزبناء')}</span>
              </div>
              <div className="panel">
                <Package />
                <b>{data.stats.pendingOrders}</b>
                <span>{t('Demandes en attente', 'الطلبات المعلقة')}</span>
              </div>
              <div className="panel">
                <Clock />
                <b>{data.stats.expired}</b>
                <span>{t('Échéances dépassées', 'الاشتراكات اللي سالات')}</span>
              </div>
            </div>
            <nav
              className="row admin-tabs"
              aria-label={t('Rubriques de l’administration', 'أقسام الإدارة')}
            >
              {[
                ['clients', t('Clients', 'الزبناء')],
                ['orders', t('Commandes', 'الطلبات')],
                ['audit', t('Historique', 'التتبع')],
              ].map(([v, l]) => (
                <button
                  className={tab === v ? 'primary' : 'secondary'}
                  key={v}
                  aria-pressed={tab === v}
                  onClick={() => {
                    if (leaveDesign()) setTab(v);
                  }}
                >
                  {l}
                </button>
              ))}
              <a
                className="secondary admin-tab-link"
                href={'/admin/references?lang=' + (ar ? 'ar' : 'fr')}
              >
                {t('Mes Références', 'مراجعي')}
              </a>
            </nav>
            {tab === 'clients' && (
              <>
                <form
                  className="admin-client-search"
                  role="search"
                  aria-label={t('Rechercher un client', 'البحث عن زبون')}
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (leaveDesign()) void load({ search });
                  }}
                >
                  <label className="field">
                    {t('Rechercher', 'قلب')}
                    <input
                      type="search"
                      value={search}
                      maxLength={120}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t('Nom ou e-mail', 'الاسم ولا الإيميل')}
                    />
                  </label>
                  <button className="secondary" disabled={busy} type="submit">
                    {t('Rechercher', 'قلب')}
                  </button>
                  {(search || data.search) && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => {
                        if (!leaveDesign()) return;
                        setSearch('');
                        void load({ search: '' });
                      }}
                    >
                      {t('Effacer la recherche', 'مسح البحث')}
                    </button>
                  )}
                </form>
                {data.profiles.map((p: any) => (
                  <article className="admin-client-card" key={p.id}>
                    <AdminClientEditor
                      key={p.id + managementRevision(p)}
                      profile={p}
                      ar={ar}
                      busy={busy}
                      onSave={save}
                    />
                    <div className="admin-client-tools">
                      <a
                        className="secondary small"
                        href={'/c/' + p.id}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t('Voir la carte publique', 'شوف الكارط العمومية')}
                      </a>
                    </div>
                    <button
                      type="button"
                      className="secondary small"
                      disabled={busy}
                      aria-expanded={designId === p.id}
                      onClick={() => {
                        if (designId === p.id) leaveDesign();
                        else if (leaveDesign()) setDesignId(p.id);
                      }}
                    >
                      {t('Mise en page de la carte', 'تنسيق الكارط')}
                    </button>
                    {designId === p.id && (
                      <AdminDesignEditor
                        key={p.id}
                        profile={p}
                        ar={ar}
                        onClose={() => {
                          setDesignId('');
                          void load();
                        }}
                        onDirtyChange={setDesignDirty}
                        onSaved={(result) =>
                          setData((current: any) => ({
                            ...current,
                            profiles: current.profiles.map((item: any) =>
                              item.id === p.id
                                ? {
                                    ...item,
                                    data: JSON.stringify(result.data),
                                    updated: result.revision,
                                  }
                                : item,
                            ),
                          }))
                        }
                      />
                    )}
                    <CatalogRightsEditor
                      key={p.id + p.plan + (p.catalog_rights || '') + (p.client_access || '')}
                      profile={p}
                      ar={ar}
                      busy={busy}
                      onSave={save}
                    />
                  </article>
                ))}
                {!data.profiles.length && (
                  <div className="empty">
                    {data.search
                      ? t('Aucun résultat pour cette recherche.', 'ما لقينا حتى نتيجة لهاد البحث.')
                      : t(
                          'Les comptes clients apparaîtront ici après leur inscription.',
                          'حسابات الزبناء غادي تبان هنا من بعد التسجيل.',
                        )}
                  </div>
                )}
              </>
            )}
            {tab === 'orders' && (
              <section className="panel">
                {data.orders.map((o: any) => (
                  <article className="request" key={o.id}>
                    <div>
                      <span className="eyebrow">
                        {o.kind === 'renewal' ? t('Renouvellement · ', 'تجديد · ') : ''}
                        {offerLabel(o.plan, ar)}
                        {o.amount != null ? ` · ${o.amount} ${t('DH', 'درهم')}` : ''}
                      </span>
                      <h3>
                        {o.data
                          ? profileName(JSON.parse(o.data))
                          : t('Client sans carte', 'زبون بلا كارط')}
                      </h3>
                      <p>{o.email}</p>
                      <p className="hint">
                        {o.created.slice(0, 10)} · {o.id.slice(0, 8)}
                      </p>
                    </div>
                    <PaymentReceiptUpload orderId={o.id} ar={ar} admin />
                    {o.applied ? (
                      <span className="badge">{t('Abonnement activé', 'الاشتراك مفعّل')}</span>
                    ) : (
                      o.status === 'paid' &&
                      (isPlatformPlan(o.plan) || o.kind === 'renewal') && (
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => save({ action: 'activateOrder', id: o.id })}
                        >
                          {t('Activer ou renouveler · 12 mois', 'فعّل ولا جدّد · 12 شهر')}
                        </button>
                      )
                    )}
                    <label className="field">
                      {t('Statut', 'الحالة')}
                      <select
                        value={o.status}
                        disabled={busy}
                        onChange={(e) =>
                          save({ action: 'order', id: o.id, status: e.target.value })
                        }
                      >
                        {Object.entries(statuses).map(([v, l]: any) => (
                          <option key={v} value={v}>
                            {String(l).split(' / ')[ar ? 1 : 0]}
                          </option>
                        ))}
                      </select>
                    </label>
                  </article>
                ))}
                {!data.orders.length && (
                  <div className="empty">
                    {t('Aucune demande de pack.', 'ما كاين حتى طلب ديال الپاك.')}
                  </div>
                )}
              </section>
            )}
            {tab === 'audit' && (
              <section className="panel">
                {data.audit.map((a: any) => (
                  <div className="request" key={a.id}>
                    <div>
                      <strong>{a.action}</strong>
                      <p className="hint">
                        {a.actor} · {a.target.slice(0, 8)}
                      </p>
                    </div>
                    <span className="hint">
                      {new Date(a.created).toLocaleString(ar ? 'ar-MA' : 'fr-MA', {
                        timeZone: 'Africa/Casablanca',
                      })}
                    </span>
                  </div>
                ))}
                {!data.audit.length && (
                  <div className="empty">
                    {t(
                      'Les actions administratives apparaîtront ici.',
                      'الإجراءات ديال الإدارة غادي تبان هنا.',
                    )}
                  </div>
                )}
              </section>
            )}
            <LoadMore
              page={data.pages[tab === 'clients' ? 'profiles' : tab]}
              busy={busy}
              ar={ar}
              onClick={() => {
                if (loading.current) return;
                const section = (tab === 'clients' ? 'profiles' : tab) as
                  | 'profiles'
                  | 'orders'
                  | 'audit';
                void load({ section, cursor: data.pages[section].nextCursor });
              }}
            />
          </>
        )}
      </main>
      <SiteFooter ar={ar} />
    </div>
  );
}
