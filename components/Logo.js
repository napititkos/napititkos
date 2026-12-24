// A Titkosírás logója (public/logo-*.png, átlátszó háttérrel). A méretet a size (px) adja,
// vagy ha az null, a szülő CSS-e (pl. a fejlécben em-ben, a felirathoz igazítva). A kép
// méretváltozatai: 96, 192, 384 px - a böngésző a kijelző sűrűségéhez illőt tölti be.
// Alkalmi időszakokban a kos helyén a szezonális változat (site-logo-season).
export default function Logo({ size = 32, className = '', style }) {
  return (
    <span
      className={`logo-placeholder ${className}`.trim()}
      style={typeof size === 'number' ? { width: size, height: size, ...style } : style}
      aria-hidden="true"
    >
      <img
        className="site-logo"
        src="/logo-96.webp"
        srcSet="/logo-96.webp 96w, /logo-192.webp 192w, /logo-384.webp 384w"
        sizes={typeof size === 'number' ? `${size}px` : '64px'}
        alt=""
        draggable={false}
      />
      {/* Alkalmi kos (karácsonykor sapkás, halloweenkor szellemes, húsvétkor nyuszifüles, szilveszterkor
          és a születésnapon bulizós): a CSS választja ki a <html> osztálya szerint, háttérképként, így
          csak az aznapi kép töltődik le, és csak akkor (lásd lib/season.js). */}
      <span className="site-logo-season" />
    </span>
  );
}
