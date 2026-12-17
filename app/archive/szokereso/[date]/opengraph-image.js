import { renderArchiveCard } from '../../../../lib/socialCard';
import { archiveSzo } from '../../../../lib/sharedPuzzle';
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
  const p = await archiveSzo(date);
  if (!p) return renderWordmark({ ...OG.szo, xmas: isXmasDate() });
  return renderArchiveCard({ kind: 'szo', title: `Szókereső #${p.number}`, sub: huDate(date), level: p.level, grid: p.grid, xmas: isXmasDate(date) });
}
