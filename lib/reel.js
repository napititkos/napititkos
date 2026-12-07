import { kv } from './kv';
import { todayStr, isValidDateStr } from './date';
import { isXmasDate } from './xmas';
import { peekTheme, socialConfig, themeFor } from './social';
import { tiktokConfigured, AUTH_KEY } from './tiktok';
import { youtubeConfigured, YT_AUTH_KEY } from './youtube';
import { mondayOf, reelCaptions, reelEntries, reelWeekFor, addDays, todayEntry } from './reelData';

// A heti összefoglaló videó adatai a GitHub Actions renderelőjének (scripts/reel). A videó a közös
// világos/sötét ritmusban van (platformonként külön témával), saját jelzőkkel:
// social:reel<platform>:<hétfő>. A jelző a téma mellett a kiment poszt azonosítóját, linkjét és a
// felhasznált zene forrásmegjelölését is tárolja, így egy ismételt futás nem posztol duplán, az
// admin felület pedig mutatja a linkeket és a TikTokra bemásolandó teljes szöveget.
export const PLATFORMS = ['fb', 'ig', 'tt', 'yt'];
const WEEK_TTL = 8 * 24 * 60 * 60;
export const reelKey = (platform, from) => `social:reel${platform}:${from}`;
const ID_FIELD = { fb: 'postId', ig: 'mediaId', tt: 'publishId', yt: 'videoId' };
// A linkek csak ezekre az oldalakra mutathatnak.
const URL_HOSTS = /^https:\/\/(www\.)?(facebook\.com|instagram\.com|youtube\.com|youtu\.be)\//;

async function connected() {
  const [tt, yt] = await Promise.all([kv.get(AUTH_KEY), kv.get(YT_AUTH_KEY)]);
  return { tt: tiktokConfigured() && !!tt?.refreshToken, yt: youtubeConfigured() && !!yt?.refreshToken };
}

// Platformonkénti téma (a próbafuttatás nem osztja ki) és a már kiment posztok.
async function platformState(keyOf, conn, dry) {
  const active = ['fb', 'ig', ...(conn.tt ? ['tt'] : []), ...(conn.yt ? ['yt'] : [])];
  const themes = {};
  for (const p of active) themes[p] = dry ? await peekTheme(p, keyOf(p)) : await themeFor(p, keyOf(p));
  const flags = await Promise.all(PLATFORMS.map((p) => kv.get(keyOf(p))));
  const done = Object.fromEntries(PLATFORMS.map((p, i) => [p, flags[i]?.[ID_FIELD[p]] || null]));
  const links = Object.fromEntries(PLATFORMS.map((p, i) => [p, flags[i]?.url || null]));
  return { themes, done, links };
}

export async function reelData({ siteUrl, from: wanted, dry = false, now = new Date() }) {
  const today = todayStr(now);
  let { from, to } = reelWeekFor(today);
  if (wanted) {
    if (!isValidDateStr(wanted) || mondayOf(wanted) !== wanted || wanted >= mondayOf(today)) return { error: 'bad-week' };
    from = wanted;
    to = addDays(wanted, 6);
  }
  const [history, list] = await Promise.all([kv.get('rotation:history'), kv.get('puzzles:list')]);
  const puzzles = reelEntries({ history: history || [], list: list || [], from, to, today });
  const conn = await connected();
  // A témát csak akkor osztjuk ki (és léptetjük a ritmust), ha lesz is mit posztolni.
  const keyOf = (p) => reelKey(p, from);
  const st = puzzles.length ? await platformState(keyOf, conn, dry) : { ...(await platformState(keyOf, { tt: false, yt: false }, true)), themes: {} };
  return {
    kind: 'week',
    from,
    to,
    today,
    xmas: isXmasDate(today),
    puzzles,
    todayPuzzle: puzzles.length ? todayEntry({ history: history || [], list: list || [], today }) : null,
    configured: { ...socialConfig(), ...conn },
    themes: st.themes,
    done: st.done,
    links: st.links,
    captions: reelCaptions({ from, to, siteUrl }),
  };
}

// A renderelő jelzi, hogy egy platformra kiment a videó (azonosító, opcionális link és a zene
// kötelező forrásmegjelölése).
export async function markReelPosted({ from, platform, id, url, music }) {
  if (!PLATFORMS.includes(platform)) return false;
  if (typeof id !== 'string' || !/^[\w:.~-]{1,120}$/.test(id)) return false;
  if (url != null && (typeof url !== 'string' || url.length > 300 || !URL_HOSTS.test(url))) return false;
  if (music != null && (typeof music !== 'string' || music.length > 200 || /[\u0000-\u001f]/.test(music))) return false;
  if (!isValidDateStr(from) || mondayOf(from) !== from) return false;
  const key = reelKey(platform, from);
  const st = (await kv.get(key)) || {};
  st[ID_FIELD[platform]] = id;
  if (url) st.url = url;
  if (music) st.music = music;
  st.postedAt = new Date().toISOString();
  await kv.set(key, st, WEEK_TTL);
  return true;
}

// Zár a dupla posztolás ellen: a feltöltő a feltöltés előtt lefoglalja a platformot (SET NX). Ha egy
// korábbi futás már lefoglalta (vagy a poszt kiment), egy újabb futás (tartalék időpont, kézi indítás)
// nem posztol. A zárat csak az a futás oldja fel, amelyik biztosan tudja, hogy a hiba a közzététel
// előtt történt; ha a hiba közben vagy után jött, a zár marad, és csak az admin oldhatja fel
// (miután ellenőrizte, hogy a poszt tényleg nem ment ki).
export const postLockKey = (key) => `${key}:zar`;
export async function claimPost(key, platform, ttl) {
  if ((await kv.get(key))?.[ID_FIELD[platform]]) return false;
  return kv.setIfAbsent(postLockKey(key), { at: new Date().toISOString() }, ttl);
}
export async function releasePost(key) {
  await kv.del(postLockKey(key));
}

// Az admin felületnek: egy videó platformonkénti állapota (kiment-e, mikor, link; folyamatban vagy
// bizonytalan-e: zárolva, de még nincs kész-jelzés).
export async function videoStatus(keyOf) {
  const flags = await Promise.all(PLATFORMS.map((p) => kv.get(keyOf(p))));
  const locks = await Promise.all(PLATFORMS.map((p) => kv.get(postLockKey(keyOf(p)))));
  return Object.fromEntries(PLATFORMS.map((p, i) => {
    const id = flags[i]?.[ID_FIELD[p]] || null;
    return [p, { id, url: flags[i]?.url || null, postedAt: flags[i]?.postedAt || null, music: flags[i]?.music || null, lockedAt: !id && locks[i]?.at ? locks[i].at : null }];
  }));
}

// A heti videó platformjának lefoglalása / feloldása (a feltöltő hívja a CRON_SECRET-tel).
export async function lockReel({ from, platform, action }) {
  if (!PLATFORMS.includes(platform) || !isValidDateStr(from) || mondayOf(from) !== from) return null;
  const key = reelKey(platform, from);
  if (action === 'claim') return claimPost(key, platform, WEEK_TTL);
  if (action === 'release') { await releasePost(key); return true; }
  return null;
}
