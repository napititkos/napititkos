// Tutorial-videók (Kisokos-epizódok) a közösségi oldalakra: kézzel posztolva. A videókat és a
// posztszövegeket a scripts/reel/tutorials.mjs készíti el egy mappába (videó + szöveg epizódonként).
// Tiszta adat és függvények (Node-ból és tesztből is betölthető).

export const HOW = 'Így fejtsd meg!';

// Az epizódok sorrendje: a titkosírás részei és a többi játék felváltva.
export const TUTORIAL_EPISODES = [
  { id: 'kezdetek', game: 'titkos', title: 'Titkosírás', part: '1. rész: Kezdetek', path: '/titkosiras' },
  { id: 'szokereso', game: 'szo', title: 'Szókereső', part: HOW, path: '/szokereso' },
  { id: 'betujatek', game: 'titkos', title: 'Titkosírás', part: '2. rész: Betűjáték', path: '/titkosiras' },
  { id: 'szolanc', game: 'szolanc', title: 'Szólánc', part: HOW, path: '/szolanc' },
  { id: 'szojatek', game: 'titkos', title: 'Titkosírás', part: '3. rész: Szójáték', path: '/titkosiras' },
  { id: 'sudoku', game: 'sudoku', title: 'Sudoku', part: HOW, path: '/sudoku' },
  { id: 'joker', game: 'titkos', title: 'Titkosírás', part: '4. rész: Joker', path: '/titkosiras' },
  { id: 'mini', game: 'mini', title: 'Heti Mini', part: HOW, path: '/mini' },
];

const TAGS = {
  titkos: '#titkosírás #kriptikusrejtvény #rejtvény #fejtörő #kisokos #napititkos',
  szo: '#szókereső #szójáték #rejtvény #fejtörő #kisokos #napititkos',
  szolanc: '#szólánc #szójáték #rejtvény #fejtörő #kisokos #napititkos',
  sudoku: '#sudoku #logika #rejtvény #fejtörő #kisokos #napititkos',
  mini: '#minikeresztrejtvény #keresztrejtvény #rejtvény #kisokos #napititkos',
};

// TikTokon legfeljebb 5 hashtag mehet.
export const tikTokTags = (tags) => String(tags).split(/\s+/).filter((t) => t.startsWith('#')).slice(0, 5).join(' ');

export function tutorialCaptions(episode, siteUrl) {
  const host = siteUrl.replace(/^https?:\/\/(www\.)?/, '');
  const name = `${episode.title} - ${episode.part}`;
  // a titkosírás részeinél a rész címe mellé; a többinél a rész címe maga az „Így fejtsd meg!”
  const how = episode.part === HOW ? '' : `${HOW} `;
  const tags = TAGS[episode.game] || '#napititkos';
  return {
    fb: `Kisokos: ${name}\n\n${how}Próbáld ki te is, a link az első hozzászólásban.\n\n${tags}`,
    fbComment: `Próbáld ki itt: ${siteUrl}${episode.path}`,
    ig: `Kisokos: ${name}\n\n${how}Próbáld ki te is, a link az első hozzászólásban és a profilban.\n\n${tags}`,
    igComment: `Próbáld ki itt: ${siteUrl}${episode.path}`,
    // TikTokon legfeljebb 5 hashtag
    tt: `Kisokos: ${name} ${how}Próbáld ki: ${host} ${tikTokTags(tags)}`,
    ytTitle: `Kisokos: ${name} | napititkos.hu #Shorts`.slice(0, 100),
    ytDescription: `Kisokos: ${name} ${how}Próbáld ki a ${host} oldalon: ${siteUrl}${episode.path}\n\n${tags} #Shorts`,
  };
}
