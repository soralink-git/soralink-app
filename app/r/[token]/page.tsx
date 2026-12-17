import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { allowRequest } from '../../lib/rate-limit';
import { readReferencesByQrToken } from '../../lib/references-service';
import { db } from '../../lib/server';
import ReadOnlyReferencesView from './view';

export const metadata: Metadata = {
  title: 'Mes Références — SoraLink',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function ReferencesQrPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const ar = sp.lang === 'ar';

  let data: Awaited<ReturnType<typeof readReferencesByQrToken>> = null;
  try {
    const ip = (await headers()).get('cf-connecting-ip') || '';
    const database = db();
    const allowed = !ip || (await allowRequest(database, 'refqr:' + ip, 120, 3600000));
    if (allowed) {
      data = await readReferencesByQrToken(database, token);
    }
  } catch {
    data = null;
  }

  return (
    <ReadOnlyReferencesView
      found={!!data}
      client={data?.client}
      contracts={data?.contracts || []}
      fieldDefinitions={data?.fieldDefinitions || []}
      categories={data?.categories || []}
      initialArabic={ar}
    />
  );
}
