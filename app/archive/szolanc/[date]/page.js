import { notFound } from 'next/navigation';
import { SzolancArchivePage } from '../../../../components/ArchiveGamePages';
import { archiveSzolanc } from '../../../../lib/sharedPuzzle';
import { huDate } from '../../../../lib/format';

// Egy korábbi rejtvény saját oldala (/archive/szolanc/[date]), a Korábbi rejtvények listáján kívül: a link
// előnézete (kép a rejtvénnyel) és a címe ehhez a rejtvényhez készül. Vendégként a bejelentkezés.
export const revalidate = 3600;

export async function generateMetadata({ params }) {
  const { date } = await params;
  const p = await archiveSzolanc(date);
  if (!p) return { title: { absolute: 'Napititkos.hu - Korábbi rejtvények' }, robots: { index: false } };
  const title = `Szólánc #${p.number} (${huDate(date)}): ${p.start} → ${p.end}`;
  const description = 'Egy korábbi Szólánc a napititkos.hu-n: juss el a kezdő szóból a célszóig, lépésenként egy betűt változtatva!';
  return {
    title: { absolute: `Napititkos.hu - ${title}`.slice(0, 120) },
    description,
    alternates: { canonical: `/archive/szolanc/${date}` },
    openGraph: { title, description, url: `https://napititkos.hu/archive/szolanc/${date}`, siteName: 'napititkos.hu', locale: 'hu_HU', type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ params }) {
  const { date } = await params;
  const p = await archiveSzolanc(date);
  if (!p) notFound();
  return <SzolancArchivePage focus={{ ...p }} />;
}
