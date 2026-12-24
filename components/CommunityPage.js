'use client';
import BackButton from './BackButton';
import { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import Icon from './Icon';
import SolvedMark from './SolvedMark';
import PrettySelect from './PrettySelect';
import ClueLine from './ClueLine';
import { enumerationFor } from '../lib/format';

const SORTS = [
  { key: 'new', label: 'Legfrissebb elöl' },
  { key: 'old', label: 'Legrégebbi elöl' },
  { key: 'best', label: 'Legjobbra értékelt elöl' },
  { key: 'worst', label: 'Leggyengébbre értékelt elöl' },
];

export { Stars } from './Stars';
import { Stars } from './Stars';

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch {
    return '';
  }
}

// Közösségi titkosírások: a játékosok által beküldött rejtvények listája. A lista csak a
// rejtvény szövegét, az értékelést és a beküldőt mutatja; rányomva a rejtvény saját oldala nyílik
// meg (/kozossegi/<azonosító>), a listán kívül.
export default function CommunityPage() {
  const { status } = useSession();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [sort, setSort] = useState('new');

  function load() {
    fetch('/api/community', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items || []);
        // A főoldali "Új!" jelzéshez: eddig a legutóbbi beküldésig láttuk a közösségi listát
        // (bejelentkezve a szerveren, vendégként ezen az eszközön tároljuk).
        if (status === 'authenticated') fetch('/api/community/seen', { method: 'POST' }).catch(() => {});
        try {
          const latest = (d.items || []).reduce((mx, x) => Math.max(mx, Date.parse(x.createdAt) || 0), 0);
          localStorage.setItem('community-seen-at', String(Math.max(latest, Number(localStorage.getItem('community-seen-at')) || 0)));
        } catch {}
      })
      .catch(() => setError('Nem sikerült betölteni a közösségi Titkosírásokat.'));
  }
  // A régi megosztott link (/kozossegi?r=<azonosító>): a rejtvény saját oldalára visz.
  useEffect(() => {
    try {
      const r = new URLSearchParams(window.location.search).get('r');
      if (r && /^[A-Za-z0-9_-]{1,80}$/.test(r)) window.location.replace(`/kozossegi/${r}`);
    } catch {}
  }, []);
  useEffect(() => {
    // A lista vendégeknek is betöltődik (megfejteni csak bejelentkezve lehet).
    if (status !== 'loading') load();
  }, [status]);

  const sorted = useMemo(() => {
    if (!items) return [];
    const by = [...items];
    const t = (x) => Date.parse(x.createdAt) || 0;
    const rating = (x) => (x.avg == null ? -1 : x.avg);
    if (sort === 'new') by.sort((a, b) => t(b) - t(a));
    if (sort === 'old') by.sort((a, b) => t(a) - t(b));
    // Értékelés szerint; azonos átlagnál a több értékelést kapott, majd a frissebb előbb.
    if (sort === 'best') by.sort((a, b) => rating(b) - rating(a) || b.ratingCount - a.ratingCount || t(b) - t(a));
    if (sort === 'worst') by.sort((a, b) => (a.avg == null) - (b.avg == null) || rating(a) - rating(b) || t(b) - t(a));
    return by;
  }, [items, sort]);

  return (
    <div className="wrap">
      <h1 className="sr-only">Közösségi Titkosírások</h1>
      {/* Felül az „Írj te is” gomb, alatta egy sorban a rendezés és a főoldal gomb. */}
      <a className="community-cta" href="/submit">
        <Icon src="/icons/Rejtveny_bekuldese.png" size={22} className="icon-on-accent" /> Írj te is Titkosírást!
      </a>
      <div className="kisokos-tabrow sel-row filter-row">
        <div className="ach-filter">
          <span aria-hidden="true">Rendezés:</span>
          <PrettySelect value={sort} onChange={setSort} label="Rendezés" options={SORTS.map((s) => [s.key, s.label])} />
        </div>
        <a className="pill quick-pill home-pill" href="/" aria-label="Főoldal" title="Főoldal">
          <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" className="quick-ico">
            <path d="M2 7.5 8 2.5l6 5M3.5 6.5V13h3.5V9.5h2V13h3.5V6.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="home-label">Főoldal</span>
        </a>
      </div>
      <>

      {error && <div className="card">{error}</div>}
      {!error && items === null && <div className="card page-loading">Betöltés…</div>}
      {items && items.length === 0 && (
        <div className="card">Még nincs közösségi Titkosírás. Legyél te az első!</div>
      )}
      {sorted.map((it) => (
        <div className="card community-item" key={it.id} id={`k-${it.id}`}>
          <a className="community-head" href={`/kozossegi/${it.id}`}>
            <ClueLine text={`${it.clue} ${it.enumeration || ''}`.trim()} className="community-clue" lines={8} />
            <span className="community-meta">
              <span className="community-rating-row">
                {it.avg != null ? (
                  <span className="community-rating">
                    <Stars value={it.avg} />
                    <span>
                      {it.avg.toLocaleString('hu-HU')} ({it.ratingCount} értékelés)
                    </span>
                  </span>
                ) : (
                  <span className="community-rating muted">Még nincs értékelés</span>
                )}
              </span>
              <span>
                {it.number ? `#${it.number} · ` : ''}Beküldte: <b>{it.name || 'Névtelen'}</b> · {formatDate(it.createdAt)}
              </span>
            </span>
            {/* Jobbra a megfejtve-doboz: pipával, ha megfejtette, különben üresen (mint a korábbiaknál). */}
            <SolvedMark done={!!it.solved} />
          </a>
        </div>
      ))}
      </>
    </div>
  );
}
