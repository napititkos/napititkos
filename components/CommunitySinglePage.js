'use client';
import { useState } from 'react';
import CommunityDetail from './CommunityDetail';
import { Stars } from './Stars';
import { huDay } from './ArchiveSingle';

// Egy közösségi Titkosírás saját oldala (/kozossegi/<azonosító>), a listán kívül: felül a vissza
// gomb a Közösségi Titkosírásokhoz, alatta a kártya a napi fejlécével (cím, értékelés, dátum,
// beküldő), benne a megoldó felület, az értékelés, a másolás és a visszajelzés; megfejtés után a
// „Többi közösségi Titkosírás”. focus: a szerverről { id, clue, enumeration, createdAt, submittedBy }.
export default function CommunitySinglePage({ focus }) {
  const [info, setInfo] = useState(null);
  const dateLabel = focus.createdAt ? huDay(String(focus.createdAt).slice(0, 10)) : '';
  return (
    <div className="wrap">
      <h1 className="sr-only">
        Közösségi Titkosírás{focus.number ? ` #${focus.number}` : ''}: {focus.clue} {focus.enumeration}
      </h1>
      <a href="/kozossegi" className="pill quick-pill back-pill kisokos-back back-long" aria-label="Vissza a Közösségi Titkosírásokhoz">
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" className="quick-ico">
          <path d="M13 8H3M7.5 3.5 3 8l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="bp-label">Vissza a Közösségi Titkosírásokhoz</span>
      </a>
      <div className="card puzzle-card archive-single community-single">
        <div className="topbar">
          <div className="topbar-main">
            <div className="puzzle-title">Közösségi Titkosírás{focus.number ? ` #${focus.number}` : ''}</div>
            <div className="topbar-sub">
              <span className="topbar-pills">
                {info?.avg != null && (
                  <span className="community-rating">
                    <Stars value={info.avg} />
                    <span>{info.avg.toLocaleString('hu-HU')}</span>
                  </span>
                )}
              </span>
              {focus.submittedBy && <span className="submitted-by">Beküldte: {focus.submittedBy}</span>}
            </div>
          </div>
          {dateLabel && <div className="topbar-date">{dateLabel}</div>}
        </div>
        <CommunityDetail id={focus.id} number={focus.number} standalone onLoaded={setInfo} onDeleted={() => window.location.assign('/kozossegi')} />
      </div>
    </div>
  );
}
