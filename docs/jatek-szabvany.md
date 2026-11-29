# Játék-szabvány (napititkos.hu)

Ez a leírás rögzíti, hogyan néz ki és hogyan épül fel egy játék az oldalon. Új játéknál ezt kell
követni, hogy minden játék egyformán viselkedjen és nézzen ki. A felsorolt komponensek már
léteznek, újra kell használni őket, nem újat írni.

## 1. Oldalszerkezet (felülről lefelé)

1. **Fejléc-felirat** (`components/Nav.js` + `components/Wordmark.js`): a játék neve nagybetűvel,
   a kos a név egyik O betűjének helyén, a TITKOSÍRÁS elrendezésében és méretében
   (`brand-mid`, a kos-O ugyanakkora és ugyanott áll). Ha a névben nincs O, a kos a két szó közé
   kerül keret nélkül (lásd HETI MINI). A Fredokából hiányzó Ő/Ű ékezetét a betűtípus Ó-jából vágjuk
   ki (`ODbl`), soha nem tartalék betűtípussal. A játék oldalán a felirat a főoldalra visz,
   az aloldalakon (Kisokos, Korábbiak stb.) a játékhoz. Új változatot a Nav `GAME_PATHS`,
   `variant` és `BRAND_LABEL` részébe kell felvenni.
2. **Gombsor** (`components/GameBar.js`, `game="<kulcs>"`): balra Értesítések, majd Ranglista
   (a játék fülén nyílik), Kisokos (`/kisokos?tab=<kulcs>`), Trófeák, jobbra Főoldal. Keskeny
   kijelzőn magától tömörít (először a hosszabb Főoldal felirat, aztán a trófeaszámláló tűnik el).
3. **A játék kártyája** (`<div className="card">`), benne:
   - **Fejléc** (`components/GameHead.js`): balra fent a cím a titkosírás „Napi titkosírás #N”
     stílusában (`puzzle-title`), pl. „Napi Sudoku #12”. Napi nehézséggel: jobbra fent a dátum
     (év, hónap, nap), lent balra „Nehézség: x/5” buborékban, jobbra az időmérő buborékban.
     Nehézség nélkül (pl. heti játék): fent a cím, lent balra a dátum, jobbra az időmérő.
   - **Maga a játék.** A rács (tábla) maximális szélessége korlátozott, minden más (haladásjelző,
     gombok, üzenetdoboz, kérdéssáv) kitölti a kártya szélességét.
   - **Saját billentyűzet**, ahol számot vagy választ kell beírni: mobilon ne jöjjön fel a telefon
     billentyűzete (nincs `input`, vagy `inputMode="none"`), gépen viszont működjön a billentyűzet.
     Megfejtés után semmi ne kérjen billentyűzetet, és ne maradjon kijelölés.
   - **Megfejtés után:** konfetti (`components/Confetti.js`), **megfejtési hullám**
     (`lib/winWave.js` + `.win-wave`: rácson a bal alsó sarokból a jobb felsőbe átlónként, sorban
     balról jobbra, két körben), statisztika buborékokban (Időd, Átlagidő, Megoldások), és
     **„Eredmény másolása”** (`components/CopyResultButton.js`): nap, sorszám, nehézség, időpont,
     idő, ahol van pont, ott pont/max.
   - Külön „Megtaláltad!” jellegű zöld szöveg nincs, az időt a statisztika mutatja.
4. **Lenti csempék** (`components/GameFooter.js`): Korábbi rejtvények és Közösségi rejtvények
   (régi méretben, ikonnal), alattuk a többi játék csempéje (`GameTile`), a főoldalival egyező
   kinézetben, középre igazított szöveggel (mobilon balra).

## 2. Ami minden játékhoz kell

- **Főoldali csempe** (`components/Hub.js`, `GameTile big`): balra a játék logója (saját SVG a
  `components/GameIcons.js`-ben), mellette a név (kos nélkül, a játék színeivel) és egy rövid alcím,
  jobbra a teljesítés jelölődoboza (lekerekített fekete négyzet, teljesítve lila pipával).
- **Üdvözlő ablak** első látogatáskor: `useFirstVisit('<kulcs>')` (`lib/firstVisit.js`), két gomb
  (Bezárás, Kisokos); a fiókban is megjegyződik.
- **Kisokos** fül (`components/KisokosTabs.js`): gyakorló rejtvény mentés nélkül (`preview`), a kos
  (`components/RamCoach.js`) lépésenként magyaráz; a gördítés animált, és ne gördítsen el
  indításkor.
- **Ranglista** fül (`components/LeaderboardModal.js`): „Nullázódik: … múlva”; vendégként a
  vendégnévvel szerepel.
- **Korábbiak** fül (`app/archive/page.js`): év és hónap szerinti dobozok, „x/y megfejtve”,
  kicsinyítve csak a lényeg és jobbra a pipa (`components/SolvedMark.js`), lenyitva a részletek.
- **Trófeák** (`lib/achievements.js`, `game: '<kulcs>'`), a trófeák ablakában saját csoport.
- **A Régész** (Általános): a Korábbi rejtvények oldal meglátogatásáért (`recordArchiveVisit`).
- **Linkes trófeák:** a trófeán `link` mező → gomb a megfelelő oldalra (alapból ceruza, `linkIcon`
  megadásával más ikon, pl. a Régésznél a Korábbi rejtvények doboza).
- **Megosztási kép (kötelező):** minden játékoldalnak legyen `opengraph-image.js`-e a fejléc
  feliratával (`lib/ogWordmark.js`, `OG.<játék>`).
- **Ranglista API:** `Cache-Control: no-store` (CDN-gyorsítótár nélkül), különben megfejtés után a
  játékos egy ideig nem látja magát a listán.
- **Egyszer fejthető meg (kötelező):** a megfejtést a szerver rögzíti a szereplőhöz (fiók, vendégként
  az eszköz), és a napi feladvány lekérésekor (`?device=…`) visszaadja a saját eredményt. Ha van, a
  játék megfejtett állapotban jelenik meg, és nem tölthető ki újra – más eszközön és bejelentkezés
  után sem. Bejelentkezéskor az eszközön vendégként beküldött eredmény átkerül a fiókhoz (mint a
  Sudokunál és a Szóláncnál). A helyi mentés csak kényelmi gyorsítás, nem ez dönt.
- **Dobogós ranglista-felúszás:** megfejtéskor `openLeaderboardIfTop(tab)` – a lista a hullám alatt
  betöltődik, és a hullám végén azonnal felúszik.
- **Teljes nap** (`lib/dailyDone.js`): ha egy napon minden napi rejtvény kész, a nap a haladás
  `allDoneDays` listájába kerül (Általános trófeák: 1/5/10 teljes nap). Új játéknál a `dailyDone`
  függvénybe is fel kell venni; a lista csak bővül, így a korábbi teljes napok nem vesznek el.
- **Több méret egy játékon belül** (pl. Sudoku 6×6 / 9×9): a főoldali csempén méretenként egy
  jelölődoboz, alatta a méret felirata (`GameTile` `checks`), mindegyik a saját rejtvényére visz; ha az
  egyik kész, maga a csempe a másikra visz.
- **Profil**: játékonkénti statisztika (`app/account/page.js`).
- **Megosztási kép** (`app/<útvonal>/opengraph-image.js` + `lib/ogWordmark.js`).
- **Admin** csempe és oldal: a mai és a következő 7 nap előnézete, kipróbálás, „Új kérése”.
- **Haladás szinkron**: amit a játékos elér, a `lib/progress.js` mezőiben (és a
  `lib/validate.js`-ben) tárolódik, így eszközök között és bejelentkezés után is megmarad.

## 3. Kinézet

- Szűrők és legördülők: mindig az oldal stílusában (lekerekített, lila keret, saját nyíl –
  `select.pretty-select`), soha alapértelmezett böngészős legördülő.
- Ablakok (modal): bezáró X jobbra fent, egy sorban a címmel (`.has-close-tl` +
  `.modal-close-tl`), mellette a meglévő bezárási módok is maradnak.
- Listás ablakok (Ranglista, Trófeák): `components/FramedModal.js`. A kijelző teljes magasságát
  kitölti: fent rögzített fejléc (cím, számláló, választó), középen keretben a görgethető lista, a lap
  alján rögzített lábléc két gombbal (Bezárás, Játszom – az aktuális játékhoz visz). Váltáskor csak a
  középső rész (és ami a fejlécben változik) töltődik újra. A ranglista a saját eredményhez ugrik,
  lehetőleg középre. Új játéknál a `GAME_HREF` listába is fel kell venni.
- Világos és sötét mód, 320–1280 px szélesség, és a kontrasztellenőrzés (WCAG AA) mindig teljesüljön.
- Több méretű játék (pl. Sudoku 6×6 / 9×9): a méretváltó gombok a nehézség sorának bal szélén
  (`GameHead` `lead`), a kiválasztott kiemelve; a méret a címben is (`?m=9`). A ranglistán a méretváltó
  a kereten belül, felül, rögzítve, teljes szélességben kettéosztva (a fejléc nem változik); az
  archívumban a lenyitott nap alatt. Mindkét méretnek külön ranglistája, eredménye és trófeái vannak.
- Keresők: a díszfeliratok és a logók betűrácsai `data-nosnippet` jelölést kapnak; minden játékoldalnak
  saját `layout.js`-ben címe és leírása van (`metadata`).
- Nehézség: hétfő, kedd 1/5 · szerda, csütörtök 2/5 · péntek 3/5 · szombat 4/5 · vasárnap 5/5
  (`lib/dayLevel.js`).


## Közösségi posztok (Facebook, Instagram)
- **Világos / sötét ritmus platformonként:** minden poszt az előzőhöz képest a másik témát kapja, a
  poszt fajtájától függetlenül (titkosírás, szókereső + szólánc, heti mini). Új poszttípusnál a téma
  mindig `themeFor(platform, jelzőkulcs)` (`lib/social.js`), és a kép címe kapja meg (`&t=`).
- **Facebook:** naponta két poszt (titkosírás; szókereső + szólánc egymás mellett), a sorrendjük
  naponta cserélődik; hetente a heti mini. **Instagram:** naponta a titkosírás, hetente a heti mini.
- **Kijelölés:** a játék felülete (betűk, csempék, gombok, csillagok) nem jelölhető ki; szöveget csak a
  rejtvény tényleges szövegében lehet kijelölni (`.clue-text`, `.community-clue`, `.mini-cluebar-text`).
- **Billentyűzet:** felugró ablak vagy a Kisokos blokkoló lépése alatt a beviteli mezők nem kapnak
  fókuszt (FocusGuard), így a telefon billentyűzete sem nyílik fel idő előtt.
