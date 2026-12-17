import { notFound } from 'next/navigation';
import { SudokuArchivePage } from '../../../../components/ArchiveGamePages';
import { archiveSudoku } from '../../../../lib/sharedPuzzle';
import { huDate } from '../../../../lib/format';

// Egy korábbi rejtvény saját oldala (/archive/sudoku9/[date]), a Korábbi rejtvények listáján kívül: a link
// előnézete (kép a rejtvénnyel) és a címe ehhez a rejtvényhez készül. Vendégként a bejelentkezés.
export const revalidate = 3600;

export async function generateMetadata({ params }) {
  const { date } = await params;
  const p = await archiveSudoku(date, 9);
  if (!p) return { title: { absolute: 'Napititkos.hu - Korábbi rejtvények' }, robots: { index: false } };
  const title = `Sudoku 9×9 #${p.number} (${huDate(date)})`;
  const description = 'Egy korábbi 9×9-es Sudoku a napititkos.hu-n.';
  return {
    title: { absolute: `Napititkos.hu - ${title}`.slice(0, 120) },
    description,
    alternates: { canonical: `/archive/sudoku9/${date}` },
    openGraph: { title, description, url: `https://napititkos.hu/archive/sudoku9/${date}`, siteName: 'napititkos.hu', locale: 'hu_HU', type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ params }) {
  const { date } = await params;
  const p = await archiveSudoku(date, 9);
  if (!p) notFound();
  return <SudokuArchivePage focus={{ ...p }} />;
}
