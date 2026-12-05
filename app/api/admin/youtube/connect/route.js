export const dynamic = 'force-dynamic';

import { adminUser, isAdminRequest } from '../../../../../lib/adminAuth';
import { getSiteUrl } from '../../../../../lib/siteUrl';
import { youtubeConfigured, ytStartAuthorize } from '../../../../../lib/youtube';

// A YouTube-csatorna összekapcsolásának indítása: átirányítás a Google belépési oldalára.
export async function GET(req) {
  if (!(await isAdminRequest(req))) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const siteUrl = getSiteUrl();
  if (!youtubeConfigured()) return Response.redirect(`${siteUrl}/admin/videok?yt_hiba=nincs-beallitva`, 303);
  const user = await adminUser();
  return Response.redirect(await ytStartAuthorize({ siteUrl, uid: user.id }), 303);
}
