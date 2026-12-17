'use client';
import AuthPrompt from './AuthPrompt';
import CopyResultButton from './CopyResultButton';
import Icon from './Icon';

// Egy korábbi rejtvény (vagy közösségi Titkosírás) külön oldalának kerete, a listán kívül: felül a
// vissza gomb (pl. „Vissza a Korábbi Szókeresőkhöz”), alatta a kártya a napi fejlécével (cím és
// sorszám, nehézség, dátum, beküldő), benne a játék; alul a „Rejtvény másolása” (a rejtvény saját
// linkjével), megfejtés után mellette a „Többi …” gomb, ami visszavisz a listához.
// guest: vendégként a játék helyén a bejelentkezés (a korábbi rejtvények bejelentkezéshez kötöttek).
export default function ArchiveSingle({
  backHref,
  backLabel,
  title,
  number = 0,
  level = 0,
  dateLabel = '',
  author = '',
  solved = false,
  copyText,
  moreHref,
  moreLabel = 'Többi korábbi rejtvény',
  moreIcon = '/icons/Korabbi_titkosirasok.png',
  guest = false,
  callbackUrl = '/',
  guestText = 'A megfejtéshez jelentkezz be vagy regisztrálj!',
  gameActions = false,
  children,
}) {
  return (
    <div className="wrap">
      <h1 className="sr-only">
        {title}
        {number > 0 ? ` #${number}` : ''}
        {dateLabel ? ` (${dateLabel})` : ''}
      </h1>
      <a href={backHref} className="pill quick-pill back-pill kisokos-back back-long" aria-label={backLabel}>
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" className="quick-ico">
          <path d="M13 8H3M7.5 3.5 3 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="bp-label">{backLabel}</span>
      </a>
      <div className={`card puzzle-card archive-single${solved ? ' is-answered' : ''}`}>
        <div className="topbar">
          <div className="topbar-main">
            <div className="puzzle-title">
              {title}
              {number > 0 ? ` #${number}` : ''}
            </div>
            <div className="topbar-sub">
              <span className="topbar-pills">{level >= 1 && <span className="timer difficulty-pill">Nehézség: {level}/5</span>}</span>
              {author && <span className="submitted-by">Beküldte: {author}</span>}
            </div>
          </div>
          {dateLabel && <div className="topbar-date">{dateLabel}</div>}
        </div>
        {guest ? (
          <AuthPrompt callbackUrl={callbackUrl}>
            <p className="auth-prompt-text">{guestText}</p>
          </AuthPrompt>
        ) : (
          children
        )}
        {/* gameActions: a játék megfejtés után a saját gombsorát mutatja (eredmény másolása, a „Többi
            korábbi rejtvény” stb.), addig itt a rejtvény linkjének másolása van. */}
        {!(gameActions && solved && !guest) && (
          <div className="result-actions game-result-actions">
            <CopyResultButton round label="Rejtvény másolása" done="Rejtvény vágólapra másolva!" text={copyText} />
            {solved && moreHref && <MoreButton href={moreHref} label={moreLabel} icon={moreIcon} />}
          </div>
        )}
      </div>
    </div>
  );
}

// „Többi korábbi rejtvény”: vissza a listához (az archívum ikonjával), a játékok gombsorában is.
export function MoreButton({ href, label = 'Többi korábbi rejtvény', icon = '/icons/Korabbi_titkosirasok.png' }) {
  return (
    <div className="result-action">
      <a className="primary round-btn" href={href} aria-label={label}>
        <Icon src={icon} size={22} className="icon-on-accent" />
      </a>
      <span>{label}</span>
    </div>
  );
}

// "2026-10-12" -> "2026. október 12."
export function huDay(iso) {
  try {
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' });
  } catch {
    return iso;
  }
}
