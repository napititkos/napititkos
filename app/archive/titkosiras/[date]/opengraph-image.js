import { renderSocialCard } from '../../../../lib/socialCard';
import { archiveTitkos } from '../../../../lib/sharedPuzzle';
import { isXmasDate } from '../../../../lib/xmas';
import { OG, OG_SIZE, renderWordmark } from '../../../../lib/ogWordmark';

export const runtime = 'nodejs';
// A kép a rejtvény szövegéből készül (megfejtés nélkül); egy napig gyorsítótárban marad.
export const revalidate = 86400;
export const alt = 'Korábbi Titkosírás a napititkos.hu-n';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function Image({ params }) {
  const { date } = await params;
  const p = await archiveTitkos(date);
  if (!p) return renderWordmark({ ...OG.napi, xmas: isXmasDate() });
  return renderSocialCard({ entry: { clue: p.clue, answer: p.answer, shownDate: date }, format: 'fb', dayNumber: p.dayNumber, theme: 'light', xmas: isXmasDate(date) });
}
