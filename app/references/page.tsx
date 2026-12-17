import type { Metadata } from 'next';
import ReferencesClientApp from './ui';

export const metadata: Metadata = {
  title: 'Mes Références — SoraLink',
  robots: { index: false, follow: false },
};

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const params = await searchParams;
  return <ReferencesClientApp initialArabic={params.lang === 'ar'} />;
}
