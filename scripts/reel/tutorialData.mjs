// A tutorial-videók (Kisokos-epizódok) forgatókönyve: minden epizód a Kisokos saját gyakorló
// példáját mutatja be néhány lépésben ("beat"): egy rövid felirat a kos buborékában, és a táblán
// hozzá tartozó mozgás (kiemelés, nyíl, betűhúzás, számbeírás). A szövegek a Kisokos üzeneteiből
// rövidítve; a tartalom a lib/kisokosDemos.js és lib/tutorialPuzzles.js példáiból jön.
import { TUTORIAL_EPISODES } from '../../lib/tutorialReel.js';
import { TUTORIAL_TASKS } from '../../lib/tutorialPuzzles.js';
import { KEZDETEK_PUZZLE, SZO_DEMO, SZOLANC_DEMO, MINI_DEMO_ROWS, MINI_DEMO_ENTRIES } from '../../lib/kisokosDemos.js';
import { reelTokens } from '../../lib/reelData.js';
import { enumerationFor } from '../../lib/format.js';
import { generateSudoku } from '../../lib/sudokuGen.js';
import { szoPointsOf } from '../../lib/szoPoints.js';

const task = (group, id) => TUTORIAL_TASKS[group].find((t) => t.id === id).puzzle;

// Titkosírás: egy epizód a Kisokos-szakasz összes példáját (feladatát) bemutatja, egymás után,
// mint fejezeteket. Feladatonként a lépések sorban felfedik a készletet, a mutatót, a definíciót,
// végül a megoldást. A lépés "task" mezője mondja meg, melyik feladat kártyája látszik.
function titkos(list) {
  const tasks = [];
  const beats = [];
  list.forEach(({ puzzle, texts, pre = [] }, k) => {
    const tokens = reelTokens(puzzle.clue, puzzle.hints);
    const has = (t) => tokens.some((x) => x.m?.includes(t));
    tasks.push({ tokens, enumeration: enumerationFor(puzzle.answer), answer: puzzle.answer.toUpperCase() });
    for (const b of pre) beats.push({ ...b, task: b.comp != null ? null : k, reveal: [] });
    if (texts.intro) beats.push({ text: texts.intro, task: k, reveal: [] });
    if (texts.enumeration) beats.push({ text: texts.enumeration, task: k, reveal: [], enumFocus: true });
    const order = ['fodder', 'indikator', 'definicio'].filter(has);
    order.forEach((t, i) => beats.push({ text: texts[t], task: k, reveal: order.slice(0, i + 1) }));
    beats.push({ text: texts.solution, task: k, reveal: order, answer: true });
  });
  return { kind: 'titkos', tasks, beats };
}

// A rejtvény egy tipptípusának szavai a videóban (a honlap Kisokosa változatlan marad).
function withDefinition(puzzle, words) {
  return { ...puzzle, hints: { ...puzzle.hints, definicio: { ...(puzzle.hints?.definicio || {}), enabled: true, words } } };
}

const SCRIPTS = {
  kezdetek: () =>
    titkos([
      {
        puzzle: KEZDETEK_PUZZLE,
        // Mielőtt a rejtvény megjelenik: a rejtvény három része (comp: 0 = mind a három, 1-3 = egyenként).
        pre: [
          { comp: 0, text: 'A titkosírás kriptikus rejtvény. Minden rejtvény három részből áll: készletből, mutatóból és definícióból.' },
          { comp: 1, text: 'A készlet az alapanyag: ebből a szóból vagy betűkből rakjuk össze a megfejtést.' },
          { comp: 2, text: 'A mutató megmondja, mit kell tenni a készlettel: például megfordítani, összekeverni vagy elrejteni.' },
          { comp: 3, text: 'A definíció a megfejtés jelentése. Általában a mondat elején vagy a végén áll.' },
        ],
        texts: {
          intro: 'Nézzük egy rejtvényen!',
          enumeration: 'A zárójelben lévő szám a megfejtés hossza: most egy 4 betűs szót keresünk.',
          fodder: 'Készlet: a „mozi”. Ebből a szóból formáljuk meg a megfejtést.',
          indikator: 'Mutató: a „fordulatos”. Ez megfordítást jelez: a készletet visszafelé kell olvasni.',
          definicio: 'Definíció: az „Erős”. Ez a megfejtés jelentése: egy erős dolgot keresünk.',
          solution: 'A MOZI visszafelé: IZOM. Az izom pedig erős. Megvan!',
        },
      },
    ]),
  szojatek: () =>
    titkos([
      {
        puzzle: task('szojatek', 'szojatek-1'),
        texts: {
          intro: 'Szójátéknál teljes szavakat keresünk: szinonimákat, vagy egy kategória tagjait, például italokat.',
          fodder: 'Készlet: a „háborúban”, a „zavaros” és az „alma”.',
          indikator: 'Mutató: a „határok közt talált”: a zavaros szó határai, a Z és az S közé kerül az ALMA. A háborúban lelt ital pedig a BOR.',
          definicio: 'Definíció: a „Rettenetes”. Erre keresünk egy szinonimát.',
          solution: 'BOR + ZALMAS = BORZALMAS, ami rettenetes.',
        },
      },
      {
        puzzle: task('szojatek', 'szojatek-2'),
        texts: {
          fodder: 'Második példa. Készlet: az „édesapa” és a „ladik”.',
          indikator: 'Mutatók: a „régimódi” édesapa az ATYA, az „üres” ladikból csak a széle marad, az L és a K, a „lépve” pedig közéjük teszi az ATYA szót.',
          definicio: 'Definíció: a „sáros lesz”. Valami sáros dolgot keresünk.',
          solution: 'L + ATYA + K = LATYAK, ami bizony sáros.',
        },
      },
    ]),
  betujatek: () =>
    titkos([
      {
        // A videóban a definíció a teljes „ma ki oldja ezt meg” (nem csak a „ma ki”).
        puzzle: withDefinition(task('betujatek', 'betujatek-1'), [5, 6, 7, 8, 9]),
        texts: {
          intro: 'Betűjátéknál a betűket kell cserélni, mozgatni vagy összekeverni.',
          fodder: 'Készlet: a „malom”. Ezzel a szóval kell valamit csinálni.',
          indikator: 'Mutató: a „középső tengelye elgörbült”. A MALOM középső betűje, az L elgörbül, és J lesz belőle.',
          definicio: 'Definíció: a „ma ki oldja ezt meg”. Picit másképp kell olvasni: egy maki fogja megoldani, a megfejtés a makihoz kapcsolódik.',
          solution: 'A MALOM elgörbült középső tengellyel: MAJOM.',
        },
      },
      {
        puzzle: task('betujatek', 'betujatek-2'),
        texts: {
          fodder: 'Második példa. Készlet: az „ortó” és a „dán”. Ezek betűiből lesz a megfejtés.',
          indikator: 'Mutató: az „összetöri”. Ez anagramma-jelző: a készlet betűit össze kell keverni.',
          definicio: 'Definíció: a „gyorsan forog”. Mi az, ami gyorsan forog?',
          solution: 'ORTÓ + DÁN összekeverve: TORNÁDÓ.',
        },
      },
    ]),
  joker: () =>
    titkos([
      {
        puzzle: task('joker', 'joker-1'),
        texts: {
          intro: 'A Joker a legkreatívabb kategória: néha nincs is külön mutató, és egészen másképp kell olvasni a mondatot.',
          fodder: 'Készlet: a „Na, na!”. Két ugyanolyan dolog: hogy mondjuk ezt másképp?',
          definicio: 'Definíció: „hol hajtsak fejet?”. A megfejtés a kérdésre ad választ.',
          solution: 'Két NA egy PÁR NA: PÁRNA. Oda hajtjuk a fejünket!',
        },
      },
      {
        puzzle: task('joker', 'joker-2'),
        texts: {
          fodder: 'Második példa. Készlet: az árak. Hány darab micsoda ez? Hat ár!',
          definicio: 'Definíció: az országok. Mi a közös bennük? Mindegyik Magyarország szomszédja.',
          solution: 'Hat ár: HATÁR. Ezekkel az országokkal közös a határunk.',
        },
      },
      {
        puzzle: task('joker', 'joker-3'),
        texts: {
          indikator: 'Harmadik példa. Mutató: a „magyar elveri a török csapatot”. Ez egy történelmi személyre utal.',
          definicio: 'Definíció: a „baseball játékos”. Ennek egy fajtáját keressük.',
          solution: 'Dobó István verte vissza a törököt Egerben, a baseballban pedig a dobó dobja a labdát: DOBÓ.',
        },
      },
    ]),

  szokereso: () => {
    const word = (w) => ({ word: w, path: SZO_DEMO.paths[w], points: szoPointsOf(w) });
    return {
      kind: 'szo',
      grid: SZO_DEMO.grid,
      beats: [
        { text: 'Minden nap új 3×3-as rácsot kapsz: keresd meg az összes elrejtett szót!' },
        { text: 'Húzd össze a szomszédos betűket, átlósan is lehet. Egy betűt egy szóban csak egyszer használhatsz.', ...word('láng') },
        { text: 'Minél hosszabb a szó, annál több pont jár érte.', ...word('gerle') },
        { text: 'Minden rácsban van egy 9 betűs szó is. Megtalálod?', ...word('regenerál') },
        { text: 'A haladásmutató csillagainál segítséget kapsz, a már nem használható betűk pedig kifakulnak.', bar: true },
      ],
      total: SZO_DEMO.required.length,
    };
  },

  szolanc: () => {
    const S = SZOLANC_DEMO.start.toUpperCase();
    const E = SZOLANC_DEMO.end.toUpperCase();
    return {
      kind: 'szolanc',
      start: S,
      end: E,
      beats: [
        { text: 'Fent a kezdő szó, lent a célszó. Juss el az egyikből a másikba!', rows: [] },
        { text: 'Minden lépésben pontosan egy betű változik, és létező szónak kell lennie. Ragozott alak is jó!', rows: ['BONT'] },
        { text: 'A célszó már a helyén lévő betűi kiemelve látszanak.', rows: ['BONT'], match: true },
        { text: 'Még egy lépés, és megvan: két lépésből értünk célba!', rows: ['BONT', E], match: true, done: true },
        { text: 'Más út is jó lehet, például BOLT, FOLT, FONT. A ranglistán a kevesebb lépés számít, utána az idő.', rows: ['FOLT', E], match: true, done: true, alt: true },
      ],
    };
  },

  sudoku: () => {
    const p = generateSudoku('kisokos');
    const g = p.givens;
    const sol = p.solution;
    const rowOf = (i) => Math.floor(i / 6);
    const colOf = (i) => i % 6;
    const boxOf = (i) => Math.floor(rowOf(i) / 2) * 2 + Math.floor(colOf(i) / 3);
    const peers = (i) => [...Array(36).keys()].filter((j) => j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i)));
    const cands = (i, grid) => [1, 2, 3, 4, 5, 6].filter((d) => !peers(i).some((j) => grid[j] === d));
    // Egy üres cella, ahová a megadott számok alapján egyetlen szám illik (csupasz egyes).
    const single = [...Array(36).keys()].find((i) => !g[i] && cands(i, g).length === 1);
    const grid2 = g.slice();
    grid2[single] = sol[single];
    // Jegyzetnek egy cella 2-3 jelölttel.
    const noteCell = [...Array(36).keys()].find((i) => !grid2[i] && cands(i, grid2).length >= 2 && cands(i, grid2).length <= 3);
    // Ütközés: egy üres cellába egy olyan szám, ami a sorában már szerepel.
    const clashCell = [...Array(36).keys()].find((i) => !grid2[i] && i !== noteCell && peers(i).some((j) => rowOf(j) === rowOf(i) && grid2[j]));
    const clashWith = peers(clashCell).find((j) => rowOf(j) === rowOf(clashCell) && grid2[j]);
    return {
      kind: 'sudoku',
      givens: g,
      beats: [
        { text: 'Minden sorba, oszlopba és 2×3-as dobozba az 1-6 számok kerülnek, mindegyik pontosan egyszer.', units: [0, 0, 0] },
        { text: 'Keress egy cellát, ahová csak egy szám illik: a sora, az oszlopa és a doboza minden mást kizár.', cell: single, digit: sol[single] },
        { text: 'Bizonytalan vagy? A Jegyzettel kis számokkal felírhatod, mi jöhet még szóba.', cell: single, digit: sol[single], note: noteCell, notes: cands(noteCell, grid2) },
        { text: 'Ha egy szám ütközik egy másikkal, pirossal jelöljük.', cell: single, digit: sol[single], note: noteCell, notes: cands(noteCell, grid2), clash: clashCell, clashDigit: grid2[clashWith], clashWith },
        { text: 'A nehézség a héten nő: hétfőn 1/5, vasárnap már 5/5. Van 9×9-es változat is!', cell: single, digit: sol[single], note: noteCell, notes: cands(noteCell, grid2), levels: true },
      ],
    };
  },

  mini: () => {
    const across = MINI_DEMO_ENTRIES.find((e) => e.dir === 'A' && e.row === 0 && e.col === 0);
    const down = MINI_DEMO_ENTRIES.find((e) => e.dir === 'D' && e.row === 0 && e.col === 1);
    return {
      kind: 'mini',
      rows: MINI_DEMO_ROWS,
      beats: [
        { text: 'A Heti Mini kis keresztrejtvény: soronként és oszloponként kell kitölteni.' },
        { text: `Vízszintesen: „${across.clue}”. Írd be a választ!`, entry: across, fill: [across] },
        { text: 'Ha még egyszer a cellára koppintasz, irányt váltasz.', entry: down, fill: [across], clue: `Függőlegesen: „${down.clue}”` },
        { text: 'Elakadtál? Az Ellenőrzés gomb megmutatja, mely betűid helyesek.', entry: down, fill: [across, down], check: true },
        { text: 'Minden hétfőn új mini jön, és időre megy: kerülj fel a ranglistára!', fill: [across, down], check: true },
      ],
    };
  },
};

export function tutorialEpisodeData(index) {
  const ep = TUTORIAL_EPISODES[((index % TUTORIAL_EPISODES.length) + TUTORIAL_EPISODES.length) % TUTORIAL_EPISODES.length];
  return { episode: ep, ...SCRIPTS[ep.id]() };
}
