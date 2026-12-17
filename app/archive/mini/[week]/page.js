import { notFound } from 'next/navigation';
import { MiniArchivePage } from '../../../../components/ArchiveGamePages';
import { archiveMini } from '../../../../lib/sharedPuzzle';
import { weekLabel } from '../../../../lib/isoWeek';

// Egy korábbi rejtvény saját oldala (/archive/mini/[week]), a Korábbi rejtvények listáján kívül: a link
// előnézete (kép a rejtvénnyel) és a címe ehhez a rejtvényhez készül. Vendégként a bejelentkezés.
export const revalidate = 3600;

export async function generateMetadata({ params }) {
  const { week } = await params;
  const p = await archiveMini(week);
  if (!p) return { title: { absolute: 'Napititkos.hu - Korábbi rejtvények' }, robots: { index: false } };
  const title = `Heti Mini #${p.number} (${weekLabel(week)})`;
  const description = 'Egy korábbi Heti Mini keresztrejtvény a napititkos.hu-n.';
  return {
    title: { absolute: `Napititkos.hu - ${title}`.slice(0, 120) },
    description,
    alternates: { canonical: `/archive/mini/${week}` },
    openGraph: { title, description, url: `https://napititkos.hu/archive/mini/${week}`, siteName: 'napititkos.hu', locale: 'hu_HU', type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ params }) {
  const { week } = await params;
  const p = await archiveMini(week);
  if (!p) notFound();
  return <MiniArchivePage focus={{ ...p }} />;
}
