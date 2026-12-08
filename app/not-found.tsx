'use client';
import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import BrandLink from './brand-link';
import ThemeToggle from './theme-toggle';
export default function NotFound() {
  const [ar, setAr] = useState(false);
  useEffect(() => {
    setAr(new URLSearchParams(location.search).get('lang') === 'ar');
  }, []);
  useEffect(() => {
    document.documentElement.lang = ar ? 'ar' : 'fr';
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
  }, [ar]);
  const lang = ar ? 'ar' : 'fr';
  return (
    <div className="site" dir={ar ? 'rtl' : 'ltr'}>
      <header>
        <BrandLink ar={ar} />
        <div className="header-actions">
          <ThemeToggle ar={ar} />
          <button
            className="language"
            onClick={() => {
              const next = !ar;
              setAr(next);
              const url = new URL(location.href);
              url.searchParams.set('lang', next ? 'ar' : 'fr');
              history.replaceState(null, '', url.pathname + url.search);
            }}
          >
            <Globe size={17} />
            {ar ? 'Français' : 'العربية'}
          </button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="section legal-page">
        <h1>{ar ? 'الصفحة ما متوفراش' : 'Page indisponible'}</h1>
        <p>
          {ar
            ? 'الرابط ما كاينش ولا الكارط ما منشوراش. تأكد من الرابط ولا رجع للرئيسية.'
            : 'Ce lien n’existe pas ou cette carte n’est pas publiée. Vérifiez le lien ou revenez à l’accueil.'}
        </p>
        <div className="not-found-actions">
          <a className="primary" href={'/?lang=' + lang}>
            {ar ? 'رجع للرئيسية' : 'Retour à l’accueil'}
          </a>
          <a className="secondary" href={'/demo?lang=' + lang}>
            {ar ? 'شوف العرض التجريبي' : 'Voir la démo'}
          </a>
        </div>
      </main>
    </div>
  );
}
