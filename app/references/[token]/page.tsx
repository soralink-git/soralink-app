import '../../references.css';
import { privateReferenceView } from '../../lib/references/model';
import { referencesByToken } from '../../lib/references/store';
import { db } from '../../lib/server';

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string }> };

export const metadata = {
  title: 'Mes références · SoraLink',
  robots: { index: false, follow: false },
};

const hasValue = (v: unknown) => v !== undefined && v !== null && v !== '';

export default async function Page({ params, searchParams }: Props) {
  const [{ token }, query] = await Promise.all([params, searchParams]);
  const ar = query.lang === 'ar';
  const t = (fr: string, da: string) => (ar ? da : fr);
  const document = await referencesByToken(db(), token);
  const view = document ? privateReferenceView(document) : null;
  const groups = new Map<string, NonNullable<typeof view>['entries']>();
  for (const entry of view?.entries ?? []) {
    const key = entry.category || t('Sans catégorie', 'بلا فئة');
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return (
    <main className="reference-page" lang={ar ? 'ar' : 'fr'} dir={ar ? 'rtl' : 'ltr'}>
      <h1>{t('Mes références', 'المراجع ديالي')}</h1>
      {!view ? (
        <p className="hint">{t('Cette page n’est pas disponible.', 'هاد الصفحة ما كاينة.')}</p>
      ) : view.entries.length === 0 ? (
        <p className="hint">{t('Aucune référence pour le moment.', 'ما كاين حتى مرجع دابا.')}</p>
      ) : (
        [...groups].map(([category, entries]) => (
          <section key={category} className="reference-group">
            <h2>{category}</h2>
            {entries.map((entry, index) => (
              <article key={index} className="reference-item">
                <h3>{entry.reference || entry.label}</h3>
                {entry.reference && entry.label && <p>{entry.label}</p>}
                {entry.supplier && (
                  <p className="hint">
                    {t('Fournisseur : ', 'المورّد : ')}
                    {entry.supplier}
                  </p>
                )}
                <dl>
                  {view.fields
                    .filter((field) => hasValue(entry.data[field.key]))
                    .map((field) => (
                      <div key={field.key}>
                        <dt>{field.label}</dt>
                        <dd>{String(entry.data[field.key])}</dd>
                      </div>
                    ))}
                </dl>
              </article>
            ))}
          </section>
        ))
      )}
    </main>
  );
}
