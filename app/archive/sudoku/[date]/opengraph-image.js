import { renderArchiveCard } from '../../../../lib/socialCard';
import { archiveSudoku } from '../../../../lib/sharedPuzzle';
import { isXmasDate } from '../../../../lib/xmas';
import { OG, OG_SIZE, renderWordmark } from '../../../../lib/ogWordmark';
import { huDate } from '../../../../lib/format';

export const runtime = 'nodejs';
// A kép a rejtvényből készül (megfejtés nélkül); egy napig gyorsítótárban marad.
export const revalidate = 86400;
export const alt = 'Korábbi rejtvény a napititkos.hu-n';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function Image({ params }) {
  const { date } = await params;
  const p = await archiveSudoku(date, 6);
  if (!p) return renderWordmark({ ...OG.sudoku, xmas: isXmasDate() });
  return renderArchiveCard({ kind: 'sudoku', title: `Sudoku 6×6 #${p.number}`, sub: huDate(date), level: p.level, givens: p.givens, size: 6, xmas: isXmasDate(date) });
}
