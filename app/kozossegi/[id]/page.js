import { notFound } from 'next/navigation';
import CommunitySinglePage from '../../../components/CommunitySinglePage';
import { communityTitkos } from '../../../lib/sharedPuzzle';

// Egy közösségi Titkosírás saját linkje (/kozossegi/<azonosító>): a link előnézete (kép a rejtvény
// szövegével) és a címe ehhez a rejtvényhez készül; az oldal csak ezt a rejtvényt mutatja.
export const revalidate = 300;

export async function generateMetadata({ params }) {
  const { id } = await params;
  const p = await communityTitkos(id);
  if (!p) return { title: { absolute: 'Napititkos.hu - Közösségi Titkosírások' }, robots: { index: false } };
  const title = `Közösségi Titkosírás${p.number ? ` #${p.number}` : ''}: ${p.clue} ${p.enumeration}`;
  const description = `Fejtsd meg ezt a közösségi Titkosírást${p.submittedBy ? ` (beküldte: ${p.submittedBy})` : ''} a napititkos.hu-n!`;
  return {
    title: { absolute: `Napititkos.hu - ${title}`.slice(0, 120) },
    description,
    alternates: { canonical: `/kozossegi/${id}` },
    openGraph: { title, description, url: `https://napititkos.hu/kozossegi/${id}`, siteName: 'napititkos.hu', locale: 'hu_HU', type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ params }) {
  const { id } = await params;
  const p = await communityTitkos(id);
  if (!p) notFound();
  return <CommunitySinglePage focus={{ id, number: p.number, clue: p.clue, enumeration: p.enumeration, createdAt: p.createdAt, submittedBy: p.submittedBy }} />;
}
