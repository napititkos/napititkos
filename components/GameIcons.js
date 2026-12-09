// A játékok ikonjai a főoldali és a játékok alatti csempékhez (SVG, a paletta színeivel).
// Szókereső: 3x3-as, lekerekített négyzetekből álló rács (mint a játékban) egy már meghúzott vonallal.
// Mini: 4x4-es keresztrejtvény (SOK / OKOS / KOS mindkét irányban, sötétlila fekete négyzetekkel).
// letters: a mai rács 9 betűje (a főoldalon); ilyenkor is van egy húzás (mintha a játékos épp fejtene),
// de mindig ugyanaz a három mező (fent balra, fent középen, középen), értelmes szó nélkül.
export function SzoIcon({ size = 64, letters = null }) {
  const today = Array.isArray(letters) && letters.length === 9;
  const L = today ? letters.map((x) => String(x || '').toUpperCase()) : ['K', 'O', 'S', 'S', 'O', 'K', 'O', 'K', 'S'];
  const c = (i) => [20 + (i % 3) * 30, 20 + Math.floor(i / 3) * 30];
  const path = today ? [0, 1, 4] : [0, 1, 2];
  return (
    <svg width={size || undefined} height={size || undefined} viewBox="0 0 100 100" aria-hidden="true" className="game-icon">
      {path.length > 0 && <polyline points={path.map((i) => c(i).join(',')).join(' ')} fill="none" stroke="var(--btn-primary)" strokeWidth="9" strokeLinecap="round" opacity="0.75" />}
      {L.map((ch, i) => (
        <g key={i}>
          <rect x={c(i)[0] - 12} y={c(i)[1] - 12} width="24" height="24" rx="5" fill={path.includes(i) ? 'var(--mini-active)' : 'var(--mini-sq)'} stroke="var(--mini-border)" strokeWidth="2" />
          <text x={c(i)[0]} y={c(i)[1] + 5.5} textAnchor="middle" fontSize={ch.length > 1 ? 11 : 16} fontWeight="800" fill="var(--mini-ink)" fontFamily="var(--font-baloo), sans-serif">
            {ch}
          </text>
        </g>
      ))}
    </svg>
  );
}

// Szólánc: három szó egymás alatt (BOLT → FOLT → FONT), a megváltozott betű kiemelve. A főoldalon a
// mai feladvány: start (kezdőszó) felül, end (célszó) alul, a középső sor üres; a célszóban a
// kezdőszótól eltérő betűk kiemelve. A dobozok négyzetesek, a méretük a szó hosszához igazodik
// (3-6 betű); a három sor függőlegesen középen.
export function SzolancIcon({ size = 64, start = null, end = null }) {
  const split = (w) => Array.from(String(w || '').toUpperCase());
  const today = !!(start && end);
  const W = today ? [split(start), split(start).map(() => ''), split(end)] : [split('BOLT'), split('FOLT'), split('FONT')];
  const changed = today ? [[], [], W[2].map((ch, i) => (ch !== W[0][i] ? i : -1)).filter((i) => i >= 0)] : [[], [0], [2]];
  const n = Math.max(...W.map((w) => w.length), 1);
  const gap = 3;
  const bw = Math.min(26, (88 - (n - 1) * gap) / n);
  const rgap = Math.max(4, bw * 0.22);
  const x0 = 50 - (n * bw + (n - 1) * gap) / 2;
  const y0 = 50 - (3 * bw + 2 * rgap) / 2;
  const fs = Math.min(15, bw * 0.62);
  return (
    <svg width={size || undefined} height={size || undefined} viewBox="0 0 100 100" aria-hidden="true" className="game-icon">
      {W.map((w, r) =>
        w.map((ch, c) => (
          <g key={`${r}-${c}`}>
            <rect x={x0 + c * (bw + gap)} y={y0 + r * (bw + rgap)} width={bw} height={bw} rx={Math.min(5, bw / 4)} fill={changed[r].includes(c) ? 'var(--mini-active)' : 'var(--mini-sq)'} stroke="var(--mini-border)" strokeWidth="2" />
            {ch && (
              <text x={x0 + c * (bw + gap) + bw / 2} y={y0 + r * (bw + rgap) + bw / 2 + fs * 0.36} textAnchor="middle" fontSize={fs} fontWeight="800" fill="var(--mini-ink)" fontFamily="var(--font-baloo), sans-serif">
                {ch}
              </text>
            )}
          </g>
        ))
      )}
    </svg>
  );
}

export function MiniIcon({ size = 64 }) {
  const G = ['SOK#', 'OKOS', 'KOS#', '#S##'];
  return (
    <svg width={size || undefined} height={size || undefined} viewBox="0 0 100 100" aria-hidden="true" className="game-icon">
      <rect x="4" y="4" width="92" height="92" rx="6" fill="var(--mini-black)" />
      {G.map((row, r) =>
        Array.from(row).map((ch, c) =>
          ch === '#' ? null : (
            <g key={`${r}-${c}`}>
              <rect x={7 + c * 22} y={7 + r * 22} width="20" height="20" fill="var(--mini-sq)" />
              <text x={17 + c * 22} y={22 + r * 22} textAnchor="middle" fontSize="13" fontWeight="800" fill="var(--mini-ink)" fontFamily="var(--font-baloo), sans-serif">
                {ch}
              </text>
            </g>
          )
        )
      )}
    </svg>
  );
}

// Sudoku: egy 3x2-es doboz a rácsból, 5 beírt számmal és egy üres cellával.
export function SudokuIcon({ size = 64 }) {
  const nums = [3, 1, 5, 6, null, 2];
  const W = 92 / 3;
  return (
    <svg width={size || undefined} height={size || undefined} viewBox="0 0 100 100" aria-hidden="true" className="game-icon">
      <rect x="4" y={50 - W} width="92" height={2 * W} rx="6" fill="var(--mini-sq)" stroke="var(--mini-black)" strokeWidth="4" />
      <line x1={4 + W} y1={50 - W} x2={4 + W} y2={50 + W} stroke="var(--mini-black)" strokeWidth="1.8" />
      <line x1={4 + 2 * W} y1={50 - W} x2={4 + 2 * W} y2={50 + W} stroke="var(--mini-black)" strokeWidth="1.8" />
      <line x1="4" y1="50" x2="96" y2="50" stroke="var(--mini-black)" strokeWidth="1.8" />
      {nums.map((n, i) =>
        n ? (
          <text key={i} x={4 + W * (i % 3) + W / 2} y={50 - W + W * Math.floor(i / 3) + W / 2 + 7.5} textAnchor="middle" fontSize="21" fontWeight="800" fill="var(--mini-ink)" fontFamily="var(--font-baloo), sans-serif">
            {n}
          </text>
        ) : null
      )}
    </svg>
  );
}
