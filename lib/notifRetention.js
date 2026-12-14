// Az értesítések automatikus lejárata: minden értesítés (az admin által kiírt, mindenkinek szóló és
// a személyes, pl. visszajelzés) 1 hónap után eltűnik. Kivétel a heti Mini értesítése („Új heti
// mini…”): az egy hétig él, és amikor megjön a következő heti Mini, a régi azonnal törlődik (mindig
// csak a legújabb Mini-értesítés marad meg).
export const NOTIF_MAX_AGE = 30 * 24 * 3600 * 1000;
export const MINI_NOTIF_MAX_AGE = 7 * 24 * 3600 * 1000;

export const isMiniNotice = (n) => String(n?.id || '').startsWith('mini-');

export function freshNotifications(list, now = Date.now()) {
  if (!Array.isArray(list)) return [];
  const newestMini = list.filter(isMiniNotice).reduce((mx, n) => Math.max(mx, Number(n.ts) || 0), 0);
  return list.filter((n) => {
    const age = now - (Number(n?.ts) || 0);
    if (isMiniNotice(n)) return age < MINI_NOTIF_MAX_AGE && (Number(n.ts) || 0) >= newestMini;
    return age < NOTIF_MAX_AGE;
  });
}
