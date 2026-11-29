'use client';

// „Mai rejtvény” kerek gomb a korábbi rejtvények eredménysorában (a játék mai feladványához visz).
export default function TodayButton({ href, label = 'Mai rejtvény' }) {
  return (
    <div className="result-action">
      <a className="primary round-btn" href={href} aria-label={label}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="5.5" width="16" height="14.5" rx="3" fill="none" stroke="currentColor" strokeWidth="2.6" />
          <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </a>
      <span>{label}</span>
    </div>
  );
}
