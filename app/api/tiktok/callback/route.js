export const dynamic = 'force-dynamic';

import { adminUser } from '../../../../lib/adminAuth';
import { getSiteUrl } from '../../../../lib/siteUrl';
import { completeAuthorize, takeState } from '../../../../lib/tiktok';

// A TikTok belépés visszatérése. Az admin munkamenet-süti (SameSite=Strict) egy másik oldalról
// érkező átirányításnál nem jön meg, ezért itt az egyszer használható, 10 percig élő állapotkód
// (state) hitelesít, amely ahhoz az admin fiókhoz kötött, amelyik az összekapcsolást indította -
// és ennek a fióknak most is bejelentkezve, admin joggal kell lennie.
export async function GET(req) {
  const siteUrl = getSiteUrl();
  const back = (q) => Response.redirect(`${siteUrl}/admin/videok?${q}`, 303);
  const url = new URL(req.url);
  const st = await takeState(url.searchParams.get('state'));
  if (!st) return back('hiba=allapot');
  const user = await adminUser();
  if (!user || user.id !== st.uid) return back('hiba=jogosultsag');
  if (url.searchParams.get('error')) return back('hiba=elutasitva');
  const code = url.searchParams.get('code');
  if (!code || code.length > 1000) return back('hiba=kod');
  try {
    await completeAuthorize({ code, siteUrl, uid: user.id });
  } catch (err) {
    console.error('TikTok összekapcsolás:', err.message);
    return back(err.code === 'scope' ? 'hiba=jogosultsag-feltoltes' : 'hiba=token');
  }
  return back('ok=1');
}
