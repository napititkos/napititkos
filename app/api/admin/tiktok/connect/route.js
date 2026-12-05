export const dynamic = 'force-dynamic';

import { adminUser, isAdminRequest } from '../../../../../lib/adminAuth';
import { getSiteUrl } from '../../../../../lib/siteUrl';
import { startAuthorize, tiktokConfigured } from '../../../../../lib/tiktok';

// A TikTok-fiók összekapcsolásának indítása: átirányítás a TikTok belépési oldalára.
export async function GET(req) {
  if (!(await isAdminRequest(req))) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const siteUrl = getSiteUrl();
  if (!tiktokConfigured()) return Response.redirect(`${siteUrl}/admin/videok?hiba=nincs-beallitva`, 303);
  const user = await adminUser();
  return Response.redirect(await startAuthorize({ siteUrl, uid: user.id }), 303);
}
