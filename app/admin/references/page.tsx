import type { Metadata } from 'next';
import AdminReferences from './ui';

export const metadata: Metadata = {
  title: 'Administration · Mes Références — SoraLink',
  robots: { index: false, follow: false },
};

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const params = await searchParams;
  return <AdminReferences initialArabic={params.lang === 'ar'} />;
}
