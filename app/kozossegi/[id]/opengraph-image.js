import { renderSocialCard } from '../../../lib/socialCard';
import { communityTitkos } from '../../../lib/sharedPuzzle';
import { isXmasDate } from '../../../lib/xmas';
import { OG, OG_SIZE, renderWordmark } from '../../../lib/ogWordmark';

export const runtime = 'nodejs';
// A kép a rejtvény szövegéből készül (megfejtés nélkül); egy napig gyorsítótárban marad.
export const revalidate = 86400;
export const alt = 'Közösségi Titkosírás a napititkos.hu-n';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function Image({ params }) {
  const { id } = await params;
  const p = await communityTitkos(id);
  if (!p) return renderWordmark({ ...OG.napi, xmas: isXmasDate() });
  return renderSocialCard({ entry: { clue: p.clue, answer: p.answer, shownDate: String(p.createdAt || '').slice(0, 10), submittedBy: p.submittedBy }, format: 'fb', dayNumber: p.number, theme: 'light', xmas: isXmasDate() });
}
