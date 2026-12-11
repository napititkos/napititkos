// A GitHub Actions munkafolyamatok (napi és heti videó) indítása a GitHub API-n keresztül
// (workflow_dispatch). Azért kell, mert a GitHub saját ütemezője (schedule) órákat késik, vagy
// ki is hagyja a futást; a kézi/API-s indítás viszont azonnal elindul. Az indítást a Vercel
// ütemezője (vercel.json, /api/cron/reels) végzi.
// Szükséges a Vercelen: GITHUB_DISPATCH_TOKEN (finomhangolt GitHub-token, csak ehhez a repóhoz,
// "Actions: Read and write" joggal). Opcionális: GITHUB_REPO (alapból napititkos/napititkos),
// GITHUB_DISPATCH_REF (alapból main), GITHUB_API_BASE (csak a tesztekhez).
export function dispatchConfigured() {
  return !!String(process.env.GITHUB_DISPATCH_TOKEN || '').trim();
}

export async function dispatchWorkflow(file, inputs = {}) {
  const token = String(process.env.GITHUB_DISPATCH_TOKEN || '').trim();
  if (!token) return { ok: false, error: 'not-configured' };
  const repo = String(process.env.GITHUB_REPO || 'napititkos/napititkos').trim();
  const base = String(process.env.GITHUB_API_BASE || 'https://api.github.com').trim().replace(/\/+$/, '');
  const ref = String(process.env.GITHUB_DISPATCH_REF || 'main').trim();
  try {
    const r = await fetch(`${base}/repos/${repo}/actions/workflows/${encodeURIComponent(file)}/dispatches`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'content-type': 'application/json',
        'user-agent': 'napititkos-cron',
      },
      body: JSON.stringify({ ref, inputs }),
      signal: AbortSignal.timeout(15000),
    });
    if (r.status === 204 || r.ok) return { ok: true };
    const text = (await r.text().catch(() => '')).slice(0, 300);
    return { ok: false, error: `github-${r.status}`, detail: text };
  } catch (e) {
    return { ok: false, error: 'github-unreachable', detail: String(e?.message || e).slice(0, 200) };
  }
}
