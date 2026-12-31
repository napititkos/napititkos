import './globals.css';
import SeasonDeco from '../components/SeasonDeco';
import { SEASON_INLINE_JS } from '../lib/season';
import Nav from '../components/Nav';
import Footer from '../components/Footer';
import AchievementsModal from '../components/AchievementsModal';
import LeaderboardModal from '../components/LeaderboardModal';
import TutorialModal from '../components/TutorialModal';
import AuthProvider from '../components/AuthProvider';
import ProgressSync from '../components/ProgressSync';
import { Analytics } from '@vercel/analytics/next';
// Valós felhasználói sebességmérés (Core Web Vitals) oldalanként; csak a Vercelen élesben gyűjt.
import { SpeedInsights } from '@vercel/speed-insights/next';
import ViewportVars from '../components/ViewportVars';
import FocusGuard from '../components/FocusGuard';
import BackCloser from '../components/BackCloser';
import AchievementToasts from '../components/AchievementToasts';
import AchievementCheck from '../components/AchievementCheck';
import localFont from 'next/font/local';

// A betűtípus-fájlok a repóban vannak (app/fonts, SIL Open Font License), így a build
// semmilyen külső szervert nem hív (a CI nem bukhat el a Google Fonts elérhetőségén), és
// a látogatók IP-címe sem kerül a Google-hoz (GDPR). Latin + latin-ext karakterkészlet
// (a magyar ő és ű betűkhöz), változtatható vastagságú (variable) fájlok. A gyorsabb betöltésért a
// fájlok a latin és latin-ext betűkre és néhány jelre szűkítve (fonttools), a Fredoka a használt
// 600-700 vastagságra és normál szélességre.
const fredoka = localFont({ src: './fonts/fredoka.woff2', weight: '600 700', display: 'swap', variable: '--font-fredoka' });
// A Baloo csak címekhez és számokhoz kell (a főoldalon nem): nem töltődik előre, ha nem kell.
const baloo = localFont({ src: './fonts/baloo2.woff2', weight: '400 800', display: 'swap', variable: '--font-baloo', preload: false });
const nunito = localFont({ src: './fonts/nunito.woff2', weight: '200 1000', display: 'swap', variable: '--font-nunito' });

// A böngésző (és a telepített alkalmazás) mindkét színsémát ismerje: így a háttér, a görgetősáv és
// az űrlapelemek már a stíluslap betöltése előtt is a beállított (világos/sötét) módhoz igazodnak.
export const viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F0F0FC' },
    { media: '(prefers-color-scheme: dark)', color: '#16121E' },
  ],
};

export const metadata = {
  metadataBase: new URL('https://napititkos.hu'),
  // Alapértelmezés (ha egy oldalnak nincs saját címe): a webhely egésze, nem a titkosírás - így a
  // kereső egyetlen oldalt sem mutat „Titkosírás” címmel, ha az nem a titkosírás.
  title: 'Napititkos.hu - Minden nap új rejtvények!',
  description: 'Napititkos.hu - Minden nap új rejtvények: Titkosírás (kriptikus rejtvény), Szókereső, Szólánc, Sudoku és Heti Mini keresztrejtvény. Ingyen, regisztráció nélkül is.',
  openGraph: {
    title: 'Napititkos.hu - Minden nap új rejtvények!',
    description: 'Napititkos.hu - Minden nap új rejtvények: Titkosírás (kriptikus rejtvény), Szókereső, Szólánc, Sudoku és Heti Mini keresztrejtvény. Ingyen, regisztráció nélkül is.',
    url: 'https://napititkos.hu',
    siteName: 'napititkos.hu',
    locale: 'hu_HU',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Napititkos.hu - Minden nap új rejtvények!',
    description: 'Napititkos.hu - Minden nap új rejtvények: Titkosírás (kriptikus rejtvény), Szókereső, Szólánc, Sudoku és Heti Mini keresztrejtvény. Ingyen, regisztráció nélkül is.',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="hu" suppressHydrationWarning className={`${fredoka.variable} ${baloo.variable} ${nunito.variable}`}>
      <head>
        {/* A háttér színe már a stíluslap előtt (pl. lassú vagy megszakadt kapcsolatnál) a
            beállított módnak megfelelő legyen, ne villanjon fel világosan sötét módban. */}
        <style
          dangerouslySetInnerHTML={{
            __html: 'html{background:#F0F0FC;color-scheme:light dark}@media (prefers-color-scheme:dark){html{background:#16121E}}',
          }}
        />
        {/* Alkalmi kinézet (karácsony, szilveszter és születésnap, halloween, húsvét, Pride hónap; lásd
            lib/season.js). Még a festés előtt dől el (egyetlen dátumlekérdezés), így nem villan és
            nem lassít; ?season=<név> vagy ?season=none paraméterrel kipróbálható. */}
        <script dangerouslySetInnerHTML={{ __html: SEASON_INLINE_JS }} />
        {/* Az admin gomb az első megjelenéstől a helyén legyen (ne villanjon fel oldalváltáskor). */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{if(localStorage.getItem('nav-admin')==='1')document.documentElement.classList.add('nav-admin')}catch(e){}",
          }}
        />
      </head>
      <body>
        <AuthProvider>
          <ProgressSync />
          <Nav />
          {children}
          <Footer />
          <SeasonDeco />
          <AchievementsModal />
          <LeaderboardModal />
          <TutorialModal />
          <AchievementCheck />
        </AuthProvider>
        <AchievementToasts />
        <ViewportVars />
        <FocusGuard />
        <BackCloser />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
