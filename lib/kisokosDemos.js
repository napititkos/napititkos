// A Kisokos gyakorló példái egy helyen: a játékok Kisokos-komponensei és a tutorial-videók
// (scripts/reel/tutorialData.mjs) is innen veszik őket, hogy mindig ugyanazt mutassák.
// Tiszta adat, import nélkül (Node-ból is betölthető).

// Titkosírás - Kezdetek: a bevezető rejtvény.
export const KEZDETEK_PUZZLE = {
  id: 'tutorial-kezdetek',
  clue: 'Erős lett ez a fordulatos mozi!',
  answer: 'IZOM',
  answerWords: ['IZOM'],
  hints: {
    definicio: { enabled: true, text: 'Erős, egy erős dolgot keresünk.', words: [0] },
    fodder: { enabled: true, text: 'Mozi, ezt a szót kell formálni a megfejtéssé.', words: [5] },
    indikator: {
      enabled: true,
      text: 'Mutató szavunk a fordulatos, ami egy úgynevezett megfordító mutató, a készlet szavat fordítja meg, felfedve a megfejtést.',
      words: [4],
    },
    alternativ: { enabled: false, text: '' },
    betu: { enabled: true },
  },
};

// Szókereső: a gyakorló rács (a szavak útvonalával).
export const SZO_DEMO = {"date":"kisokos","grid":["l","e","r","r","á","n","e","g","e"],"word":"regenerál","required":["len","rág","reá","egál","elán","láng","leng","ráng","reál","rege","reng","gerle","láger","lenge","negál","regále","regnál","generál","regenerál"],"bonus":["elrág","genre","lerág","ráleng"],"paths":{"lerág":[0,1,2,4,7],"len":[0,1,5],"leng":[0,1,5,7],"lenge":[0,1,5,7,6],"láng":[0,4,5,7],"láger":[0,4,7,6,3],"elrág":[1,0,3,4,7],"elán":[1,0,4,5],"reá":[2,1,4],"reál":[2,1,4,0],"reng":[2,1,5,7],"ráleng":[2,4,0,1,5,7],"ráng":[2,4,5,7],"rág":[2,4,7],"regále":[3,6,7,4,0,1],"regnál":[3,6,7,5,4,0],"rege":[3,6,7,8],"regenerál":[3,6,7,8,5,1,2,4,0],"negál":[5,8,7,4,0],"egál":[6,7,4,0],"gerle":[7,6,3,0,1],"generál":[7,8,5,1,2,4,0],"genre":[7,8,5,2,1]}};

// Szólánc: kétlépéses gyakorló lánc (BOLT -> BONT -> FONT vagy BOLT -> FOLT -> FONT).
export const SZOLANC_DEMO = { date: 'kisokos', number: 0, level: 1, start: 'bolt', end: 'font', par: 2, paths: 2 };

// Heti Mini: a gyakorló rács és a meghatározások.
export const MINI_DEMO_ROWS = [
  ['k', 'o', 's', '#', '#'],
  ['o', 'k', 'o', 's', '#'],
  ['s', 'o', 'k', '#', '#'],
  ['#', 's', '#', '#', '#'],
  ['#', '#', '#', '#', '#'],
];
export const MINI_DEMO_ENTRIES = [
  { dir: 'A', row: 0, col: 0, len: 3, word: 'kos', clue: 'Hím juh' },
  { dir: 'A', row: 1, col: 0, len: 4, word: 'okos', clue: 'Eszes, értelmes' },
  { dir: 'A', row: 2, col: 0, len: 3, word: 'sok', clue: 'Nem kevés' },
  { dir: 'A', row: 3, col: 1, len: 1, word: 's', clue: 'A „sok” első betűje' },
  { dir: 'D', row: 0, col: 0, len: 3, word: 'kos', clue: 'A nyáj vezére lehet' },
  { dir: 'D', row: 0, col: 1, len: 4, word: 'okos', clue: 'Nem buta' },
  { dir: 'D', row: 0, col: 2, len: 3, word: 'sok', clue: 'Bőséges mennyiség' },
  { dir: 'D', row: 1, col: 3, len: 1, word: 's', clue: 'Az „okos” utolsó betűje' },
];
