import { notFound } from 'next/navigation';
import ArchiveTitkosPage from '../../../../components/ArchiveTitkosPage';
import { archiveTitkos } from '../../../../lib/sharedPuzzle';
import { huDate } from '../../../../lib/format';

// Egy korábbi Titkosírás saját oldala (/archive/titkosiras/<nap>), a Korábbi rejtvények listáján
// kívül: a link előnézete (kép a rejtvény szövegével) és a címe ehhez a rejtvényhez készül.
// Vendégként a rejtvény szövege és a bejelentkezés látszik.
export const revalidate = 3600;

export async function generateMetadata({ params }) {
  const { date } = await params;
  const p = await archiveTitkos(date);
  if (!p) return { title: { absolute: 'Napititkos.hu - Korábbi rejtvények' }, robots: { index: false } };
  const title = `Titkosírás #${p.dayNumber} (${huDate(date)}): ${p.clue} ${p.enumeration}`;
  const description = `Egy korábbi napi Titkosírás (kriptikus rejtvény) a napititkos.hu-n. Meg tudod fejteni?`;
  return {
    title: { absolute: `Napititkos.hu - ${title}`.slice(0, 120) },
    description,
    alternates: { canonical: `/archive/titkosiras/${date}` },
    openGraph: { title, description, url: `https://napititkos.hu/archive/titkosiras/${date}`, siteName: 'napititkos.hu', locale: 'hu_HU', type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ params }) {
  const { date } = await params;
  const p = await archiveTitkos(date);
  if (!p) notFound();
  return <ArchiveTitkosPage focus={{ date, clue: p.clue, enumeration: p.enumeration, dayNumber: p.dayNumber, difficulty: p.difficulty, submittedBy: p.submittedBy }} />;
}
