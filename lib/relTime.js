// Mennyi ideje történt valami, magyarul, mindig csak a legnagyobb egységgel: „épp most”,
// „5 perce”, „3 órája”, „2 napja” (az értesítéseknél).
export function agoHu(ts, now = Date.now()) {
  const t = Number(ts);
  if (!Number.isFinite(t) || t <= 0) return '';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return 'épp most';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} perce`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} órája`;
  return `${Math.floor(h / 24)} napja`;
}
