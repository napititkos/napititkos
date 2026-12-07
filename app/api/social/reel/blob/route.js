export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { cronAuthorized } from '../../../../../lib/social';

// A feltöltőnek (GitHub Actions): a nyilvános Vercel Blob tárhely írási kulcsa. Ezen keresztül
// kapja meg az Instagram az eredeti videót (és a borítóképet) letöltési címről, mert a Meta a
// GitHubról érkező közvetlen feltöltést elutasítja. Csak a CRON_SECRET-tel; ha nincs beállítva
// tárhely, 404 (a feltöltő ilyenkor a Facebookos kerülőutat használja).
const noStore = { 'Cache-Control': 'no-store' };

export async function GET(req) {
  if (!process.env.CRON_SECRET) return Response.json({ error: 'not-configured' }, { status: 503 });
  if (!cronAuthorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const token = String(process.env.BLOB_READ_WRITE_TOKEN || '').trim();
  if (!token.startsWith('vercel_blob_rw_')) return Response.json({ error: 'not-configured' }, { status: 404, headers: noStore });
  return Response.json({ token }, { headers: noStore });
}
