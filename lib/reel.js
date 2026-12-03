import { kv } from './kv';
import { todayStr, isValidDateStr } from './date';
import { isXmasDate } from './xmas';
import { peekTheme, socialConfig, themeFor } from './social';
import { tiktokConfigured, AUTH_KEY } from './tiktok';
import { mondayOf, reelCaptions, reelEntries, reelWeekFor, addDays } from './reelData';

// A heti összesítő videó (Reels) adatai a GitHub Actions renderelőjének (scripts/reel). A videó a
// közös világos/sötét ritmusban van (platformonként külön témával), saját jelzőkkel:
// social:reelfb:<hétfő>, social:reelig:<hétfő>. A jelző a téma mellett a kiment poszt azonosítóját
// is tárolja, így egy ismételt futás nem posztol duplán.
const FLAG_TTL = 8 * 24 * 60 * 60;
export const reelKey = (platform, from) => `social:reel${platform}:${from}`;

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
  const cfg = socialConfig();
  const tt = await kv.get(AUTH_KEY);
  const ttConnected = tiktokConfigured() && !!tt?.refreshToken;
  const theme = async (p) => (dry ? peekTheme(p, reelKey(p, from)) : themeFor(p, reelKey(p, from)));
  const flags = await Promise.all(['fb', 'ig', 'tt'].map((p) => kv.get(reelKey(p, from))));
  return {
    from,
    to,
    today,
    xmas: isXmasDate(today),
    puzzles,
    configured: { ...cfg, tt: ttConnected },
    // A témát csak akkor osztjuk ki (és léptetjük a ritmust), ha lesz is mit posztolni.
    themes: puzzles.length ? { fb: await theme('fb'), ig: await theme('ig'), ...(ttConnected ? { tt: await theme('tt') } : {}) } : {},
    done: { fb: flags[0]?.postId || null, ig: flags[1]?.mediaId || null, tt: flags[2]?.publishId || null },
    captions: reelCaptions({ from, to, siteUrl }),
  };
}

// A renderelő jelzi, hogy egy platformra kiment a videó.
export async function markReelPosted({ from, platform, id }) {
  if (!isValidDateStr(from) || mondayOf(from) !== from) return false;
  if (!['fb', 'ig', 'tt'].includes(platform)) return false;
  if (typeof id !== 'string' || !/^[\w:.~-]{1,120}$/.test(id)) return false;
  const key = reelKey(platform, from);
  const st = (await kv.get(key)) || {};
  st[{ fb: 'postId', ig: 'mediaId', tt: 'publishId' }[platform]] = id;
  st.postedAt = new Date().toISOString();
  await kv.set(key, st, FLAG_TTL);
  return true;
}
