'use client';
import { Globe, Users, UserRound } from 'lucide-react';
import BrandLink from './brand-link';
import { accountPath } from './lib/journey-links';
import ThemeToggle from './theme-toggle';

export default function SiteHeader({
  ar,
  view,
  t,
  toggleLanguage,
  sessionChecked,
  auth,
  loaded,
  authLoading,
  canAdmin,
  accountEmail,
  busy,
  logout,
}: {
  ar: boolean;
  view: string;
  t: (fr: string, da: string) => string;
  toggleLanguage: () => void;
  sessionChecked: boolean;
  auth: boolean;
  loaded: boolean;
  authLoading: boolean;
  canAdmin: boolean;
  accountEmail: string;
  busy: boolean;
  logout: () => Promise<void>;
}) {
  return (
    <header className="site-header">
      <BrandLink ar={ar} />
      {view === 'home' && (
        <nav aria-label={t('Navigation principale', 'التنقل الرئيسي')}>
          {[
            ['fonctionnalites', 'Comment ça marche', 'كيفاش كيخدم'],
            ['exemples', 'Exemples', 'أمثلة'],
            ['tarifs', 'Offres', 'العروض'],
            ['faq', 'FAQ', 'أسئلة'],
          ].map(([anchor, f, a]) => (
            <a href={'/?lang=' + (ar ? 'ar' : 'fr') + '#' + anchor} key={anchor}>
              {t(f, a)}
            </a>
          ))}
        </nav>
      )}
      <div className="header-actions">
        <ThemeToggle ar={ar} />
        <button
          className="language"
          onClick={toggleLanguage}
          aria-label={ar ? 'Passer en français' : 'التبديل إلى العربية'}
        >
          <Globe size={16} />
          <span className="language-label">{ar ? 'FR' : 'العربية'}</span>
        </button>
        {(!sessionChecked && !auth) || (view === 'app' && (!loaded || authLoading) && !auth) ? (
          view === 'app' ? (
            <span className="header-login" role="status">
              {t('Vérification…', 'كنتحققو…')}
            </span>
          ) : (
            <span className="header-login header-login-skeleton" aria-hidden="true">
              <span className="header-skeleton-bar" />
            </span>
          )
        ) : auth ? (
          <>
            {canAdmin && (
              <a className="header-login" href={accountPath(canAdmin, ar)}>
                {t('Administration', 'الإدارة')}
              </a>
            )}
            <details className="account-menu">
              <summary aria-label={t('Compte connecté', 'الحساب اللي داخل')}>
                <span className="account-status-dot" />
                <Users size={16} />
                <span>{t('Mon compte', 'الحساب')}</span>
              </summary>
              <div className="account-menu-panel">
                <strong>{t('Connecté avec', 'داخل بـ')}</strong>
                <span dir="ltr" className="account-email">
                  {accountEmail || t('Votre compte', 'الحساب ديالك')}
                </span>
                {(canAdmin || view !== 'app') && (
                  <a href={accountPath(canAdmin, ar)}>
                    {canAdmin
                      ? t('Ouvrir l’administration', 'حل الإدارة')
                      : t('Ouvrir mon espace', 'حل الحساب ديالي')}
                  </a>
                )}
                <a href={'/references?lang=' + (ar ? 'ar' : 'fr')}>
                  {t('Mes Références', 'مراجعي')}
                </a>
                {canAdmin && (
                  <a href={'/admin/references?lang=' + (ar ? 'ar' : 'fr')}>
                    {t('Gestion Mes Références', 'تدبير مراجعي')}
                  </a>
                )}
                <button disabled={busy} onClick={logout}>
                  {t('Se déconnecter', 'خرج من الحساب')}
                </button>
              </div>
            </details>
          </>
        ) : (
          <a
            className="header-login header-login-entry"
            href={'/auth?mode=login' + (ar ? '&lang=ar' : '')}
            aria-label={t('Se connecter à mon espace', 'الدخول للحساب ديالي')}
            title={t('Connexion', 'الدخول')}
          >
            <UserRound size={18} className="header-login-icon" aria-hidden="true" />
            <span>{t('Connexion', 'الدخول')}</span>
          </a>
        )}
        {view === 'home' && sessionChecked && !canAdmin && !auth && (
          <a
            className="primary small header-start"
            href={'/auth?mode=signup' + (ar ? '&lang=ar' : '')}
          >
            {t('Créer ma carte', 'صايب الكارط')}
          </a>
        )}
      </div>
    </header>
  );
}
