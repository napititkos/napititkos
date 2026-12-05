export const metadata = { title: { absolute: 'Napititkos.hu - Felhasználási feltételek' }, alternates: { canonical: '/terms' }, robots: { index: false, follow: true } };

// Felhasználási feltételek (a TikTok fejlesztői regisztrációjához is kötelező link).
export default function TermsPage() {
  return (
    <div className="wrap">
      <h1 className="page-title">Felhasználási feltételek</h1>
      <div className="card">
        <div className="help-block">
          <p>
            Hatályos: 2026. december 3-tól. Az oldal (napititkos.hu) használatával elfogadod az
            alábbi feltételeket. Az adataid kezeléséről az{' '}
            <a className="mail-link" href="/privacy">Adatvédelmi tájékoztató</a> szól.
          </p>
        </div>
        <div className="help-block">
          <h3>A szolgáltatás</h3>
          <p>
            A napititkos.hu ingyenes, magyar nyelvű rejtvényoldal: napi titkosírás (kriptikus
            rejtvény), szókereső, szólánc, sudoku és heti mini keresztrejtvény, korábbi rejtvények,
            ranglisták, trófeák, valamint a felhasználók által beküldött közösségi rejtvények. A
            játékok bejelentkezés nélkül is használhatók; egyes funkciókhoz (pl. rejtvénybeküldés,
            értékelés, a haladás szinkronizálása) fiók szükséges.
          </p>
        </div>
        <div className="help-block">
          <h3>Fiók</h3>
          <p>
            A regisztrációhoz valós, saját e-mail-címet kell megadnod, és a belépési adataidat
            neked kell biztonságban tartanod. Egy személy egy fiókot használjon. 16 éven aluliak
            csak a törvényes képviselőjük hozzájárulásával regisztrálhatnak. A fiókodat bármikor
            törölheted a <a className="mail-link" href="/account">Fiókom és adataim</a> oldalon.
          </p>
        </div>
        <div className="help-block">
          <h3>Viselkedési szabályok</h3>
          <p>Az oldal használata során nem megengedett:</p>
          <ul>
            <li>sértő, gyűlöletkeltő, trágár vagy mások jogait sértő név, rejtvény vagy más tartalom közzététele;</li>
            <li>mások megtévesztése, más személy nevének vagy adatainak használata;</li>
            <li>a ranglisták vagy a statisztikák manipulálása, automatizált (gépi) játék vagy tömeges lekérdezés;</li>
            <li>az oldal működésének megzavarása, a biztonsági védelmek kijátszása vagy jogosulatlan hozzáférés kísérlete.</li>
          </ul>
          <p>
            A szabályok megsértése esetén az üzemeltető a tartalmat eltávolíthatja, a
            ranglista-bejegyzést törölheti, a fiókot pedig korlátozhatja vagy megszüntetheti.
          </p>
        </div>
        <div className="help-block">
          <h3>A beküldött tartalmak</h3>
          <p>
            Csak olyan rejtvényt, kérdést vagy más tartalmat küldj be, amely a saját szellemi
            alkotásod, vagy amelynek felhasználására jogosult vagy. A tartalom szerzői jogai nálad
            maradnak; a beküldéssel ingyenes, nem kizárólagos, időbeli korlát nélküli felhasználási
            engedélyt adsz az üzemeltetőnek arra, hogy a tartalmat az oldalon és az oldal
            közösségi csatornáin (posztokban, összefoglaló képeken és videókban) közzétegye,
            szükség esetén szerkessze, és a napi rejtvények közé emelje, a neved feltüntetésével.
            A saját beküldött tartalmaidat bármikor törölheted; a napi rejtvények közé már
            bekerült rejtvények szövege megmaradhat, a neved azonban ilyenkor lekerül róla.
          </p>
        </div>
        <div className="help-block">
          <h3>Szellemi tulajdon</h3>
          <p>
            Az oldal rejtvényei, szövegei, grafikai elemei és kódja az üzemeltető, illetve a
            feltüntetett alkotók (a beküldött rejtvényeknél a beküldők) szellemi tulajdonát
            képezik. A logót bundaskifli készítette; az ikonok és emojik a láblécben feltüntetett
            alkotók munkái, a megjelölt licencek szerint. A saját eredményed megosztása (pl. a
            Megosztom gombbal) és egy-egy rejtvény megosztása a forrás megjelölésével
            megengedett; a rejtvények tömeges másolása, újraközlése vagy kereskedelmi
            felhasználása az üzemeltető engedélye nélkül nem.
          </p>
        </div>
        <div className="help-block">
          <h3>Közösségi oldalak</h3>
          <p>
            Az oldal a Facebookon, az Instagramon, a TikTokon, a YouTube-on és a Redditen is jelen
            van, ahol rendszeresen megosztjuk a rejtvényeket és a heti összefoglaló videót. Ezeken
            a felületeken a saját felhasználási feltételeik és adatvédelmi szabályaik érvényesek.
            A videókat a YouTube-ra a YouTube API Szolgáltatásokon keresztül töltjük fel; a
            YouTube-videóink megtekintésével elfogadod a{' '}
            <a className="text-link" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
              YouTube Általános Szerződési Feltételeit
            </a>
            . Az adatkezelésről a{' '}
            <a className="text-link" href="/privacy#youtube">
              Adatvédelem
            </a>{' '}
            oldalon olvashatsz.
          </p>
        </div>
        <div className="help-block">
          <h3>Felelősség és elérhetőség</h3>
          <p>
            Az oldalt szórakoztató céllal, a jelenlegi állapotában és ingyenesen biztosítjuk.
            Igyekszünk folyamatosan elérhetővé és hibamentessé tenni, de ezt nem tudjuk garantálni:
            az oldal karbantartás vagy hiba miatt időnként elérhetetlen lehet, és a funkciók
            változhatnak vagy megszűnhetnek. Az üzemeltető a jogszabályok által megengedett
            mértékig nem felel az oldal használatából vagy elérhetetlenségéből eredő károkért,
            sem a felhasználók által beküldött tartalmakért.
          </p>
        </div>
        <div className="help-block">
          <h3>A feltételek módosítása</h3>
          <p>
            A feltételeket az üzemeltető módosíthatja; a módosított változat az ezen az oldalon
            való közzétételtől hatályos, a hatály dátumát az oldal tetején tüntetjük fel. Ha a
            módosítás után is használod az oldalt, azzal elfogadod az új feltételeket.
          </p>
        </div>
        <div className="help-block">
          <h3>Irányadó jog</h3>
          <p>A feltételekre a magyar jog az irányadó.</p>
        </div>
        <div className="help-block">
          <h3>Kapcsolat</h3>
          <p>
            Kérdésed vagy bejelentésed van? Írj nekünk a{' '}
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
