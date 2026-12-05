export const metadata = { title: { absolute: 'Napititkos.hu - Adatvédelem' }, alternates: { canonical: '/privacy' }, robots: { index: false, follow: true } };

export default function PrivacyPage() {
  return (
    <div className="wrap">
      <h1 className="page-title">Adatvédelmi tájékoztató</h1>
      <div className="card">
        <div className="help-block">
          <h3>Milyen adatokat kezelünk regisztrációkor?</h3>
          <p>
            Ha fiókot hozol létre (email címmel és jelszóval, Google-fiókkal, vagy a belépő
            linkes móddal), a következő adatokat tároljuk: email cím, az általad megadott név
            (vagy a Google-fiókodból kapott név), és - jelszavas regisztráció esetén - a
            jelszavad egy visszafejthetetlen, titkosított (hashelt) formában. A jelszavadat
            magát soha nem tároljuk olvasható formában.
          </p>
        </div>
        <div className="help-block">
          <h3>Bejelentkezés és munkamenet</h3>
          <p>
            Bejelentkezés után egy biztonságos, titkosított munkamenet-azonosítót (cookie-t)
            helyezünk el a böngésződben, hogy ne kelljen minden látogatáskor újra
            bejelentkezned. Ez az azonosító nem tartalmaz olvasható személyes adatot, és
            kijelentkezéskor törlődik.
          </p>
        </div>
        <div className="help-block">
          <h3>Email-visszaigazolás</h3>
          <p>
            Jelszavas regisztráció esetén egy megerősítő linket küldünk az email címedre, hogy
            biztosak legyünk benne, valóban a tiéd. Google-fiókkal vagy belépő linkkel történő
            bejelentkezés esetén ez nem szükséges, mivel ezek már önmagukban igazolják az email
            cím tulajdonjogát.
          </p>
        </div>
        <div className="help-block">
          <h3>Játék közben gyűjtött adatok</h3>
          <p>
            A megoldott rejtvényeid száma, a sorozatod (streak), a trófeáid és a Kisokosban elért
            haladásod bejelentkezés nélkül csak a saját eszközödön/böngésződben (ún.
            localStorage formájában) tárolódik. Ha bejelentkezel, ugyanezek az adatok a
            fiókodhoz kötve a szerverünkön is elmentődnek, hogy más eszközön bejelentkezve is
            megtaláld a haladásodat.
          </p>
          <p>
            A "még fejti" számlálóhoz az eszközöd egy véletlenszerű, névtelen azonosítót kap, amit
            a böngésződ tárol. Ebből csak annyit rögzítünk, hogy az adott napon megnyitotta-e a
            titkosírást, és befejezte-e. Nincs a fiókodhoz, a nevedhez vagy más adathoz kötve, és
            a szerverről két nap után törlődik.
          </p>
        </div>
        <div className="help-block">
          <h3>Ranglista</h3>
          <p>
            Ha bejelentkezve oldasz meg egy titkosírást, és a fiókodhoz tartozik név (pl.
            Google-fiókkal bejelentkezve automatikusan kapott név), azt tüntetjük fel a napi
            ranglistán. Ha nincs ilyen neved, ugyanúgy egy véletlenszerűen generált, az
            eszközödön tárolt azonosítót kapsz, mint a nem bejelentkezett felhasználók (pl.
            "GyorsRóka#A1B2"). Az email címedet soha nem tesszük közzé a ranglistán. A
            ranglista minden nap éjfélkor nullázódik.
          </p>
        </div>
        <div className="help-block">
          <h3>Reakciók</h3>
          <p>
            A napi titkosírásokra emojival reagálhatsz, bejelentkezés nélkül is. Ilyenkor a
            reakciódat egy, az eszközödön tárolt, véletlenszerű és névtelen azonosítóhoz kötjük
            (így titkosírásonként egy reakciód lehet, és később módosíthatod); bejelentkezve a
            fiókodhoz. A reakciók csak összesítve, darabszámként jelennek meg, név nélkül.
            Fióktörléskor a fiókodhoz kötött reakciók is törlődnek.
          </p>
        </div>
        <div className="help-block">
          <h3>Mini keresztrejtvény</h3>
          <p>
            A heti mini keresztrejtvény megfejtésekor eltároljuk a megfejtési idődet (bejelentkezve a
            fiókodhoz, vendégként a névtelen eszközazonosítódhoz kötve), hogy kiszámolhassuk az
            átlagidőt és a teljesítések számát. A heti ranglistán a fiókod neve, vendégként a
            vendégneved jelenik meg az idővel; e-mail-cím soha. A minikre adott reakciók ugyanúgy
            működnek, mint a titkosírásoknál. A heti adatok a következő hetektől már csak a korábbi
            rejtvényeknél, a saját megfejtésed jelzéseként számítanak.
          </p>
          <p>
            Saját mini beküldésekor a rács, a kérdések, a neved (a beküldő nevének megjelenítéséhez)
            és az e-mail-címed (csak a jogosultság ellenőrzéséhez, nem nyilvános) tárolódik. A saját
            minidet bármikor törölheted; fióktörléskor a minijeid, a megfejtéseid és a reakcióid is
            törlődnek, és az adatletöltés ezeket is tartalmazza.
          </p>
        </div>
        <div className="help-block">
          <h3>Közösségi titkosírások (saját rejtvény beküldése)</h3>
          <p>
            A rejtvény-beküldés bejelentkezést és megerősített e-mail-címet igényel. A beküldött
            rejtvény a beküldés után azonnal megjelenik a Közösségi titkosírások között: a szövegét,
            az értékelését, a beküldés dátumát és a fiókod nevét (név nélküli fióknál „Névtelen”)
            bárki láthatja, a megfejtését és a tippjeit pedig a bejelentkezett felhasználók, akik
            megfejthetik. Az e-mail-címed soha nem jelenik meg.
          </p>
          <p>
            A beküldéssel hozzájárulsz ahhoz, hogy a rejtvényedet közzétegyük, és hogy az
            üzemeltető szerkesztve vagy változatlanul a napi titkosírások közé emelje (ilyenkor a
            neved is feltüntetjük mellette). A saját beküldött rejtvényeidet bármikor törölheted a
            rejtvénynél vagy a Profilom oldalon; a szabályokat sértő rejtvényeket az üzemeltető
            eltávolíthatja.
          </p>
          <p>
            <b>Értékelés és reakció.</b> Aki bejelentkezve megfejt egy közösségi titkosírást, 1-5
            csillaggal értékelheti, és egy emoji-reakciót adhat rá. Ezeket a fiókodhoz kötve
            tároljuk (így egy rejtvényt csak egyszer értékelhetsz, és később módosíthatod), de
            mások - a beküldőt is beleértve - csak az összesített átlagot és a reakciók számát
            látják, azt nem, hogy ki adta.
          </p>
          <p>
            <b>Személyes értesítések.</b> Ha valaki értékeli a titkosírásodat vagy reagál rá, illetve
            ha bekerül a napi titkosírások közé, erről a fiókodhoz kötött, csak általad látható
            értesítést kapsz (az értékelő neve nélkül). Ezeket legfeljebb 180 napig őrizzük.
          </p>
        </div>
        <div className="help-block">
          <h3>Sütik (cookie-k)</h3>
          <p>
            A bejelentkezési munkameneten kívül nem használunk követő vagy hirdetési célú
            sütiket. A látogatottsági statisztikákat (Vercel Web Analytics) és az oldal betöltési
            sebességének méréseit (Vercel Speed Insights) anonim, összesített formában gyűjtjük,
            sütik nélkül; egyetlen látogató sem azonosítható belőlük.
          </p>
        </div>
        <div className="help-block">
          <h3>Adataid törlése</h3>
          <p>
            A fiókodat és a hozzá tartozó adatokat bármikor magad is törölheted, illetve
            letöltheted a <a className="mail-link" href="/account">Fiókom és adataim</a> oldalon
            (bejelentkezve). Ha ez nem megoldható, írj nekünk a lenti email címre - a kérésedet
            belátható időn belül teljesítjük. A törlés a fiókot, a haladást, a ranglista-bejegyzéseket,
            a személyes értesítéseket, a közösségi titkosírásaidat (azok értékeléseivel és
            reakcióival együtt), valamint a más rejtvényekre adott értékeléseidet és reakcióidat
            érinti. Ha egy rejtvényed már a napi titkosírások közé került, annak szövege megmarad,
            de a nevedet és az email címedet eltávolítjuk mellőle.
          </p>
        </div>
        <div className="help-block">
          <h3>Adatkezelő és adatfeldolgozók</h3>
          <p>
            Az adatkezelő az oldal üzemeltetője (elérhetősége lent). Az adatok kezelésében a
            következő szolgáltatók működnek közre: a Vercel (tárhely, névtelen látogatottsági
            statisztika és sebességmérés), egy adatbázis-szolgáltató (a fiókok és a játékadatok tárolása), a Resend
            (a megerősítő és belépő emailek küldése), valamint a Google (kizárólag akkor, ha
            Google-fiókkal lépsz be). Az oldal betűtípusait a saját szerverünkről szolgáljuk ki,
            ezért a látogatók IP-címe emiatt nem kerül a Google-hoz.
          </p>
        </div>
        <div className="help-block" id="youtube">
          <h3>YouTube API Szolgáltatások és közösségi oldalak</h3>
          <p>
            A heti összefoglaló videót egy automatizmus tölti fel az oldal saját közösségi
            fiókjaiba (Facebook, Instagram, TikTok, YouTube). A YouTube-ra a feltöltés a{' '}
            <a className="text-link" href="https://developers.google.com/youtube" target="_blank" rel="noopener noreferrer">
              YouTube API Szolgáltatásokon
            </a>{' '}
            keresztül történik. Ehhez az oldal üzemeltetője egyszer engedélyt adott a saját
            YouTube-csatornájához (csak videófeltöltési jogosultság); a hozzáférési kulcsot a
            szerverünkön, titkosított kapcsolaton át elérhető tárolóban őrizzük, és kizárólag a
            saját videóink feltöltésére használjuk. A látogatók és a játékosok adatai nem
            kerülnek a YouTube-hoz, és a YouTube API Szolgáltatásokon keresztül sem gyűjtünk,
            tárolunk vagy osztunk meg semmilyen adatot rólad.
          </p>
          <p>
            A YouTube használatára a{' '}
            <a className="text-link" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
              YouTube Általános Szerződési Feltételei
            </a>
            , az adatkezelésre a{' '}
            <a className="text-link" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
              Google Adatvédelmi irányelvei
            </a>{' '}
            vonatkoznak. A YouTube-hozzáférés bármikor visszavonható a{' '}
            <a className="text-link" href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">
              Google-fiók biztonsági beállításaiban
            </a>
            ; ilyenkor a tárolt kulcsot is töröljük.
          </p>
          <p lang="en">
            In English: napititkos.hu uses YouTube API Services only to upload its own weekly
            summary video to its own YouTube channel. We do not collect, store or share any user
            data through YouTube API Services. See the{' '}
            <a className="text-link" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
              YouTube Terms of Service
            </a>{' '}
            and the{' '}
            <a className="text-link" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
              Google Privacy Policy
            </a>
            . Access can be revoked at any time in the{' '}
            <a className="text-link" href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">
              Google Account security settings
            </a>
            .
          </p>
        </div>
        <div className="help-block">
          <h3>Meddig őrizzük az adatokat?</h3>
          <p>
            A fiókot és a haladást a fiók törléséig őrizzük. A napi ranglisták legfeljebb 45 napig,
            a napi összesített statisztikák legfeljebb 120 napig maradnak meg - kivéve az egyes
            titkosírások összesített, névtelen megfejtőszámát, amit az archívumhoz tartósan
            megőrzünk. A napi titkosírásokra adott reakciókat, a közösségi titkosírásokat és
            az értékeléseket a fiók vagy a rejtvény törléséig, a személyes értesítéseket legfeljebb
            180 napig őrizzük. A megerősítő és
            belépő linkek 15 perc, illetve 24 óra után lejárnak. A visszaélések elleni védelemhez
            használt ideiglenes számlálók legfeljebb egy napig tárolódnak.
          </p>
        </div>
        <div className="help-block">
          <h3>Jogaid</h3>
          <p>
            Jogod van a hozzáféréshez, a helyesbítéshez, a törléshez és az adathordozhatósághoz. Ha
            úgy érzed, hogy adataidat nem megfelelően kezeljük, panaszt tehetsz a Nemzeti
            Adatvédelmi és Információszabadság Hatóságnál (NAIH).
          </p>
        </div>
        <div className="help-block">
          <h3>Kapcsolat</h3>
          <p>
            Kérdésed van az adatkezeléssel kapcsolatban? Írj nekünk a{' '}
            <a className="mail-link" href="mailto:napititkos@gmail.com">
              napititkos@gmail.com
            </a>{' '}
            címen.
          </p>
        </div>
      </div>
    </div>
  );
}
