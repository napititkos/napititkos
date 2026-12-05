export const dynamic = 'force-dynamic';

import { adminUser } from '../../../../lib/adminAuth';
import { getSiteUrl } from '../../../../lib/siteUrl';
import { ytCompleteAuthorize, ytTakeState } from '../../../../lib/youtube';

// A Google belépés visszatérése (mint a TikToknál: az egyszer használható, 10 percig élő
// állapotkód hitelesít, amely az indító admin fiókhoz kötött; ennek most is bejelentkezve kell lennie).
export async function GET(req) {
  const siteUrl = getSiteUrl();
  const back = (q) => Response.redirect(`${siteUrl}/admin/videok?${q}`, 303);
  const url = new URL(req.url);
  const st = await ytTakeState(url.searchParams.get('state'));
  if (!st) return back('yt_hiba=allapot');
  const user = await adminUser();
  if (!user || user.id !== st.uid) return back('yt_hiba=jogosultsag');
  if (url.searchParams.get('error')) return back('yt_hiba=elutasitva');
  const code = url.searchParams.get('code');
  if (!code || code.length > 2000) return back('yt_hiba=kod');
  try {
    await ytCompleteAuthorize({ code, siteUrl, uid: user.id });
  } catch (err) {
    console.error('YouTube összekapcsolás:', err.message);
    return back(err.code === 'scope' ? 'yt_hiba=jogosultsag-feltoltes' : err.code === 'no-refresh' ? 'yt_hiba=frissito' : 'yt_hiba=token');
  }
  return back('yt_ok=1');
}
