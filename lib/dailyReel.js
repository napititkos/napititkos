import { kv } from './kv';
import { todayStr, isValidDateStr } from './date';
import { isXmasDate } from './xmas';
import { socialConfig } from './social';
import { tiktokConfigured, AUTH_KEY } from './tiktok';
import { youtubeConfigured, YT_AUTH_KEY } from './youtube';
import { dailyReelCaptions, todayEntry } from './reelData';
import { claimPost, releasePost } from './reel';

// A napi titkosírás rövid videója (Reels / Shorts / TikTok), 3 naponta, 2026. december 8-tól
// (a GitHub Actions renderelőjének: scripts/reel/post.mjs --napi). A videóban nincs megfejtés.
// Jelzők platformonként: social:dreel<platform>:<nap> (a kiment poszt azonosítója, linkje, zenéje),
// így egy ismételt futás nem posztol duplán.
export const DAILY_REEL_START = '2026-12-08';
export const DAILY_REEL_EVERY = 3;
export const PLATFORMS = ['fb', 'ig', 'tt', 'yt'];
const TTL = 8 * 24 * 60 * 60;
export const dailyReelKey = (platform, date) => `social:dreel${platform}:${date}`;
const ID_FIELD = { fb: 'postId', ig: 'mediaId', tt: 'publishId', yt: 'videoId' };
const URL_HOSTS = /^https:\/\/(www\.)?(facebook\.com|instagram\.com|youtube\.com|youtu\.be)\//;

const dayIndex = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);

// Esedékes-e a napi videó az adott napon (a kezdőnaptól minden harmadik nap).
export function dailyReelDue(date) {
  if (!isValidDateStr(date)) return false;
  const diff = dayIndex(date) - dayIndex(DAILY_REEL_START);
  return diff >= 0 && diff % DAILY_REEL_EVERY === 0;
}

export async function dailyReelData({ siteUrl, date: wanted, now = new Date() }) {
  const today = todayStr(now);
  const date = wanted || today;
  // csak már megjelent (mai vagy korábbi) rejtvényhez, hogy jövőbeli ne szivároghasson ki
  if (!isValidDateStr(date) || date > today) return { error: 'bad-date' };
  const [history, list, ttAuth, ytAuth] = await Promise.all([kv.get('rotation:history'), kv.get('puzzles:list'), kv.get(AUTH_KEY), kv.get(YT_AUTH_KEY)]);
  const puzzle = todayEntry({ history: history || [], list: list || [], today: date });
  const conn = { tt: tiktokConfigured() && !!ttAuth?.refreshToken, yt: youtubeConfigured() && !!ytAuth?.refreshToken };
  const flags = await Promise.all(PLATFORMS.map((p) => kv.get(dailyReelKey(p, date))));
  return {
    kind: 'daily',
    date,
    today,
    due: dailyReelDue(date),
    xmas: isXmasDate(date),
    puzzle: puzzle ? { ...puzzle, longDate: puzzle.huDate } : null,
    configured: { ...socialConfig(), ...conn },
    done: Object.fromEntries(PLATFORMS.map((p, i) => [p, flags[i]?.[ID_FIELD[p]] || null])),
    links: Object.fromEntries(PLATFORMS.map((p, i) => [p, flags[i]?.url || null])),
    captions: puzzle ? dailyReelCaptions({ dayNumber: puzzle.dayNumber, date, siteUrl }) : null,
  };
}

export async function markDailyReelPosted({ date, platform, id, url, music }) {
  if (!PLATFORMS.includes(platform)) return false;
  if (typeof id !== 'string' || !/^[\w:.~-]{1,120}$/.test(id)) return false;
  if (url != null && (typeof url !== 'string' || url.length > 300 || !URL_HOSTS.test(url))) return false;
  if (music != null && (typeof music !== 'string' || music.length > 200 || /[\u0000-\u001f]/.test(music))) return false;
  if (!isValidDateStr(date)) return false;
  const key = dailyReelKey(platform, date);
  const st = (await kv.get(key)) || {};
  st[ID_FIELD[platform]] = id;
  if (url) st.url = url;
  if (music) st.music = music;
  st.postedAt = new Date().toISOString();
  await kv.set(key, st, TTL);
  return true;
}

// A napi videó platformjának lefoglalása / feloldása (a dupla posztolás ellen; lásd lib/reel.js).
export async function lockDailyReel({ date, platform, action }) {
  if (!PLATFORMS.includes(platform) || !isValidDateStr(date)) return null;
  const key = dailyReelKey(platform, date);
  if (action === 'claim') return claimPost(key, platform, TTL);
  if (action === 'release') { await releasePost(key); return true; }
  return null;
}

// Az admin felületnek: a legutóbbi esedékes nap (ma vagy korábban).
export function lastDailyReelDate(today) {
  const diff = dayIndex(today) - dayIndex(DAILY_REEL_START);
  if (diff < 0) return null;
  const back = diff % DAILY_REEL_EVERY;
  return new Date((dayIndex(today) - back) * 86400000).toISOString().slice(0, 10);
}
