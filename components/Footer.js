import SocialIcon from './SocialIcon';

// Közösségi oldalak: egyszínű logók külön sorban (a Kapcsolat, Adatvédelem, Feltételek alatt).
// Az Instagram-, a TikTok- és a YouTube-cím feltételezett (napititkos); ha más, itt kell átírni.
const SOCIAL = [
  ['facebook', 'Facebook', 'https://www.facebook.com/profile.php?id=61596235281584'],
  ['instagram', 'Instagram', 'https://www.instagram.com/napititkos'],
  ['tiktok', 'TikTok', 'https://www.tiktok.com/@napititkos'],
  ['youtube', 'YouTube', 'https://www.youtube.com/@napititkos'],
  ['reddit', 'Reddit', 'https://www.reddit.com/r/napititkos/'],
];

export default function Footer() {
  return (
    <footer className="site-footer">
      {/* A keresők találati szövegébe a lábléc ne kerüljön (a jelölés div-en érvényes). */}
      <div data-nosnippet="">
      <div className="site-footer-links">
        <a href="/contact">Kapcsolat</a>
        <span className="dot">·</span>
        <a href="/privacy">Adatvédelem</a>
        <span className="dot">·</span>
        <a href="/terms">Feltételek</a>
      </div>
      <div className="site-footer-icons">
        {SOCIAL.map(([icon, label, href]) => (
          <a key={icon} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
            <SocialIcon name={icon} />
          </a>
        ))}
      </div>
      <div className="site-footer-copy">Titkosírás · napititkos.hu</div>
      <div className="site-footer-copy" style={{ marginTop: 4, opacity: 0.6 }}>
        Ikonok: Dave Gandy, Those Icons, C-mo Box, Magnific, pictranoosa -{' '}
        <a href="https://www.flaticon.com" target="_blank" rel="noopener noreferrer">
          Flaticon
        </a>
        {' · '}Logó: bundaskifli{' · '}Emoji:{' '}
        <a href="https://github.com/jdecked/twemoji" target="_blank" rel="noopener noreferrer">
          Twemoji
        </a>{' '}
        (CC-BY 4.0)
      </div>
      </div>
    </footer>
  );
}
