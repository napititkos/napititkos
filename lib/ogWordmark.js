import { ImageResponse } from 'next/og';
import { FREDOKA_BASE64 } from '../app/fredoka-font-data';
import { LOGO_PNG_BASE64 } from '../app/logo-og-data';
import { Deco, pal, ramFor, seasonOf } from './socialCard';
import { NUNITO_700_BASE64 } from '../app/nunito-font-data';

// Megosztási képek (OG) a fejlécek stílusában: a felirat (Fredoka, a kos gyűrűben az O helyén, a
// Heti Mininél a két szó között), alatta az alcím. Az Ő a betűtípusból hiányzik: az O fölé a
// betűtípus Ó betűjéből kivágott két ékezet kerül (mint az oldalon).
export const OG_SIZE = { width: 1200, height: 630 };
const INK = '#1F1A2B';
const IRAS = '#A98CBA';

// Egy darab: { t: 'SZÓ', c: INK } szöveg, { ring: true } gyűrű a kossal, { dbl: true, c } Ő.
// xmas: alkalmi változat (true = karácsony, vagy a lib/season.js szerinti név): az alkalom színei
// (a felirat lila része, a háttér), díszítése, és ahol a kos fölött nincs ékezet, ott az alkalmi kos.
export function renderWordmark({ parts: rawParts, sub, fontPx, xmas = false }) {
  const season = seasonOf(xmas);
  const SC = pal('light', season);
  const parts = season && season !== 'pride' ? rawParts.map((p) => (p.c === IRAS ? { ...p, c: SC.iras === IRAS ? p.c : season === 'xmas' ? '#C24A57' : SC.iras } : p)) : rawParts;
  const R = ramFor(season);
  const F = fontPx;
  const fontData = Buffer.from(FREDOKA_BASE64, 'base64');
  const logo = `data:image/png;base64,${LOGO_PNG_BASE64}`;
  const letters = { display: 'flex', fontSize: F, fontFamily: 'Fredoka', fontWeight: 700, letterSpacing: Math.round(0.03 * F), lineHeight: 1 };
  const RING = Math.round((parts.ringSize || 1.14) * F);
  const accent = (dx, c) => (
    <div style={{ display: 'flex', position: 'absolute', left: dx, top: -Math.round(0.1 * F), width: Math.round(0.72 * F), height: Math.round(0.24 * F), overflow: 'hidden', transform: 'scaleX(0.72)' }}>
      <div style={{ ...letters, color: c, position: 'absolute', left: 0, top: Math.round(0.1 * F) }}>Ó</div>
    </div>
  );
  const el = (p, i) => {
    if (p.ring) {
      const size = Math.round((p.size || 1.14) * F);
      const border = Math.round((p.border || 0.12) * F);
      const lg = Math.round((size - 2 * border) * 1.407);
      return (
        <div key={i} style={{ display: 'flex', position: 'relative', width: size, height: size, margin: `0 ${Math.round((p.gap ?? 0.03) * F)}px`, alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: size, height: size, border: `${border}px solid ${INK}`, borderRadius: size }} />
          {!p.acute && R.src !== logo ? (
            <img src={R.src} width={lg} height={Math.round(lg * R.ratio)} style={{ position: 'absolute', left: (size - lg) / 2, top: (size - lg) / 2 - Math.round(lg * (R.ratio - 1)) }} />
          ) : (
            <img src={logo} width={lg} height={lg} style={{ position: 'absolute', left: (size - lg) / 2, top: (size - lg) / 2 }} />
          )}
          {p.acute && (
            <div style={{ display: 'flex', position: 'absolute', left: Math.round(size / 2 - 0.3 * F), top: -Math.round(0.37 * F), width: Math.round(0.72 * F), height: Math.round(0.24 * F), overflow: 'hidden' }}>
              <div style={{ ...letters, color: INK, position: 'absolute', left: 0, top: Math.round(0.1 * F) }}>Ó</div>
            </div>
          )}
        </div>
      );
    }
    if (p.dbl) {
      return (
        <div key={i} style={{ display: 'flex', position: 'relative' }}>
          <div style={{ ...letters, color: p.c }}>O</div>
          {accent(-Math.round(0.17 * F), p.c)}
          {accent(Math.round(0.15 * F), p.c)}
        </div>
      );
    }
    return (
      <div key={i} style={{ ...letters, color: p.c, marginRight: p.space ? Math.round(0.28 * F) : 0 }}>
        {p.t}
      </div>
    );
  };
  // Ha elfér, a kos (a gyűrű) pontosan a kép vízszintes közepére kerül (a négyzetesre vágott
  // bélyegképeken is középen látszik); különben a felirat egésze van középen.
  const ringAt = parts.findIndex((p) => p.ring);
  const widthOf = (p) => (p.ring ? Math.round((p.size || 1.14) * F) + 2 * Math.round((p.gap ?? 0.03) * F) : p.dbl ? Math.round(0.68 * F) : Math.round(String(p.t).length * 0.68 * F + (p.space ? 0.28 * F : 0)));
  const half = OG_SIZE.width / 2;
  const ringW = ringAt >= 0 ? widthOf(parts[ringAt]) : 0;
  const leftW = parts.slice(0, Math.max(ringAt, 0)).reduce((a, p) => a + widthOf(p), 0);
  const rightW = parts.slice(ringAt + 1).reduce((a, p) => a + widthOf(p), 0);
  const ringCentered = ringAt >= 0 && Math.max(leftW, rightW) + ringW / 2 <= half - 40;
  const rowStyle = { display: 'flex', position: 'absolute', left: 0, width: OG_SIZE.width, top: OG_SIZE.height / 2 - Math.round(0.6 * F), height: Math.round(1.2 * F), alignItems: 'center', justifyContent: 'center' };
  const sideW = Math.round(half - ringW / 2);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', backgroundColor: season === 'xmas' ? '#F3F6F2' : season ? SC.paper : '#F0F0FC' }}>
        {season === 'xmas' ? (
          <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: OG_SIZE.width, height: OG_SIZE.height }}>
            {Array.from({ length: 30 }, (_, i) => {
              const x = (i * 397) % OG_SIZE.width, y = (i * 211 + 37) % OG_SIZE.height, z = 16 + ((i * 7) % 14);
              return (
                <svg key={i} width={z} height={z} viewBox="0 0 24 24" style={{ position: 'absolute', left: x, top: y, opacity: 0.4 }}>
                  <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 2l-2.5 2.5M12 2l2.5 2.5M12 22l-2.5-2.5M12 22l2.5-2.5" fill="none" stroke="#96B9A0" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              );
            })}
          </div>
        ) : season ? (
          <Deco season={season} w={OG_SIZE.width} h={OG_SIZE.height} C={SC} />
        ) : null}
        {/* A felirat pontosan a kép függőleges közepén, az alcím alatta. */}
        {ringCentered ? (
          <div style={rowStyle}>
            <div style={{ display: 'flex', width: sideW, justifyContent: 'flex-end', alignItems: 'center' }}>{parts.slice(0, ringAt).map(el)}</div>
            {el(parts[ringAt], ringAt)}
            <div style={{ display: 'flex', width: sideW, justifyContent: 'flex-start', alignItems: 'center' }}>{parts.slice(ringAt + 1).map((p, i) => el(p, ringAt + 1 + i))}</div>
          </div>
        ) : (
          <div style={rowStyle}>{parts.map(el)}</div>
        )}
        <div style={{ display: 'flex', position: 'absolute', left: 0, width: OG_SIZE.width, top: OG_SIZE.height / 2 + Math.round(0.6 * F) + 30, justifyContent: 'center', fontSize: 40, fontFamily: 'Nunito', fontWeight: 700, color: '#5A5270' }}>{sub}</div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: 'Fredoka', data: fontData, style: 'normal', weight: 700 },
        { name: 'Nunito', data: Buffer.from(NUNITO_700_BASE64, 'base64'), style: 'normal', weight: 700 },
      ],
    }
  );
}

export const OG = {
  napi: {
    alt: 'Napititkos.hu - minden nap friss rejtvények',
    fontPx: 128,
    sub: 'Napititkos.hu - minden nap friss rejtvények',
    parts: [{ t: 'NAPI', c: IRAS }, { t: 'TITK', c: INK }, { ring: true }, { t: 'S', c: INK }, { t: '.HU', c: IRAS }],
  },
  titkos: {
    alt: 'Titkosírás - napi kriptikus rejtvény',
    fontPx: 170,
    sub: 'napi kriptikus rejtvény · napititkos.hu',
    parts: [{ t: 'TITK', c: INK }, { ring: true }, { t: 'S', c: INK }, { t: 'ÍRÁS', c: IRAS }],
  },
  szo: {
    alt: 'Szókereső - minden nap új 3×3-as rács',
    fontPx: 160,
    sub: 'minden nap új Szókereső · napititkos.hu',
    parts: [{ t: 'SZ', c: INK }, { ring: true, acute: true }, { t: 'KERESŐ', c: IRAS }],
  },
  szolanc: {
    alt: 'Napititkos.hu - Minden nap új Szólánc!',
    fontPx: 180,
    sub: 'minden nap új Szólánc · napititkos.hu',
    parts: [{ t: 'SZ', c: INK }, { ring: true, acute: true }, { t: 'LÁNC', c: IRAS }],
  },
  sudoku: {
    alt: 'Napititkos.hu - Minden nap új Sudoku!',
    fontPx: 180,
    sub: 'minden nap új 6×6-os és 9×9-es Sudoku · napititkos.hu',
    parts: [{ t: 'SUD', c: INK }, { ring: true }, { t: 'KU', c: IRAS }],
  },
  mini: {
    alt: 'Heti Mini - hétfőnként új keresztrejtvény',
    fontPx: 180,
    sub: 'hétfőnként új keresztrejtvény · napititkos.hu',
    parts: [{ t: 'HETI', c: INK }, { ring: true, size: 1.2, border: 0.07, gap: 0.05 }, { t: 'MINI', c: IRAS }],
  },
};
