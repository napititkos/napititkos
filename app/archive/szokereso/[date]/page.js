import { notFound } from 'next/navigation';
import { SzoArchivePage } from '../../../../components/ArchiveGamePages';
import { archiveSzo } from '../../../../lib/sharedPuzzle';
import { huDate } from '../../../../lib/format';

// Egy korábbi rejtvény saját oldala (/archive/szokereso/[date]), a Korábbi rejtvények listáján kívül: a link
// előnézete (kép a rejtvénnyel) és a címe ehhez a rejtvényhez készül. Vendégként a bejelentkezés.
export const revalidate = 3600;

export async function generateMetadata({ params }) {
  const { date } = await params;
  const p = await archiveSzo(date);
  if (!p) return { title: { absolute: 'Napititkos.hu - Korábbi rejtvények' }, robots: { index: false } };
  const title = `Szókereső #${p.number} (${huDate(date)})`;
  const description = 'Egy korábbi Szókereső a napititkos.hu-n: keresd meg a szavakat a 3×3-as rácsban!';
  return {
    title: { absolute: `Napititkos.hu - ${title}`.slice(0, 120) },
    description,
    alternates: { canonical: `/archive/szokereso/${date}` },
    openGraph: { title, description, url: `https://napititkos.hu/archive/szokereso/${date}`, siteName: 'napititkos.hu', locale: 'hu_HU', type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ params }) {
  const { date } = await params;
  const p = await archiveSzo(date);
  if (!p) notFound();
  return <SzoArchivePage focus={{ ...p }} />;
}
