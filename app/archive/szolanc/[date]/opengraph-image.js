import { renderArchiveCard } from '../../../../lib/socialCard';
import { archiveSzolanc } from '../../../../lib/sharedPuzzle';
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
  const p = await archiveSzolanc(date);
  if (!p) return renderWordmark({ ...OG.szolanc, xmas: isXmasDate() });
  return renderArchiveCard({ kind: 'szolanc', title: `Szólánc #${p.number}`, sub: huDate(date), level: p.level, start: p.start, end: p.end, xmas: isXmasDate(date) });
}
