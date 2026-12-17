import { renderArchiveCard } from '../../../../lib/socialCard';
import { archiveMini } from '../../../../lib/sharedPuzzle';
import { isXmasDate } from '../../../../lib/xmas';
import { OG, OG_SIZE, renderWordmark } from '../../../../lib/ogWordmark';
import { weekLabel } from '../../../../lib/isoWeek';

export const runtime = 'nodejs';
// A kép a rejtvényből készül (megfejtés nélkül); egy napig gyorsítótárban marad.
export const revalidate = 86400;
export const alt = 'Korábbi rejtvény a napititkos.hu-n';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function Image({ params }) {
  const { week } = await params;
  const p = await archiveMini(week);
  if (!p) return renderWordmark({ ...OG.mini, xmas: isXmasDate() });
  return renderArchiveCard({ kind: 'mini', title: `Heti Mini #${p.number}`, sub: weekLabel(week), by: p.author, shape: p.shape, xmas: isXmasDate(week) });
}
