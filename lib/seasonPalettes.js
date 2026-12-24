// Az alkalmi kinézetek (lib/season.js) színei a generált képekhez (link-előnézet, közösségi posztok
// képei) és a videókhoz (reelek és borítóképeik). A honlap színei az app/globals.css-ben vannak; ezek
// azokhoz igazodnak. Kulcsok: paper (háttér), card, line, tile (üres betűdoboz), ink (szöveg),
// soft (halvány szöveg), accent (kiemelés), iras (a TITKOSÍRÁS felirat ÍRÁS része), dot (pöttyök).
export const SEASON_THEMES = {
  xmas: {
    light: { paper: '#F3F6F2', card: '#FFFFFF', line: '#CFE2D3', tile: '#B9D6C0', ink: '#1F1A2B', soft: '#4D5E52', accent: '#9E2A37', iras: '#C24A57', dot: '#CFE2D3' },
    dark: { paper: '#131A16', card: '#1B2520', line: '#2E4A38', tile: '#3E5E4A', ink: '#F0F4F0', soft: '#B9CDBF', accent: '#F3A3AB', iras: '#E58C95', dot: '#1F2D25' },
  },
  halloween: {
    light: { paper: '#F4EFF8', card: '#FFFFFF', line: '#E1D4EB', tile: '#D9C2E8', ink: '#1F1A2B', soft: '#5B4A6E', accent: '#A3470A', iras: '#E8862F', dot: '#F2B27A' },
    dark: { paper: '#17111E', card: '#221A2C', line: '#3B2E4A', tile: '#4A3860', ink: '#F4EEF8', soft: '#C7B6D8', accent: '#F5AE6B', iras: '#F09A4E', dot: '#3A2A48' },
  },
  party: {
    light: { paper: '#F1F4FB', card: '#FFFFFF', line: '#D5DDEE', tile: '#BFCDEB', ink: '#1A2140', soft: '#4C5878', accent: '#85600C', iras: '#D4A63A', dot: '#E3C06A' },
    dark: { paper: '#0F1424', card: '#18203A', line: '#2A3558', tile: '#33426E', ink: '#F1F4FB', soft: '#B5C0DE', accent: '#F0CF78', iras: '#E6BF5C', dot: '#26314F' },
  },
  easter: {
    light: { paper: '#F2F8F1', card: '#FFFFFF', line: '#CFE5D3', tile: '#BADCC1', ink: '#1F1A2B', soft: '#4D5E52', accent: '#AD366B', iras: '#E07FA8', dot: '#CFE5D3' },
    dark: { paper: '#111A14', card: '#1A261D', line: '#2B4733', tile: '#2F5238', ink: '#F0F6F1', soft: '#B9CDBF', accent: '#F4A8C7', iras: '#EE8DB5', dot: '#1E3324' },
  },
  pride: {
    light: { paper: '#F0F0FC', card: '#FFFFFF', line: '#DCD3E8', tile: '#C9BDD9', ink: '#1F1A2B', soft: '#5A5270', accent: '#8A3D74', iras: '#A98CBA', dot: '#DCD3E8', rainbow: true },
    dark: { paper: '#16121E', card: '#231D2F', line: '#3A3148', tile: '#4A3F5C', ink: '#F0F0FC', soft: '#BDB4CF', accent: '#D9BCD3', iras: '#A98CBA', dot: '#2A2336', rainbow: true },
  },
};

// A Heti Mini / Szókereső rácsainak színei a képeken (lásd lib/socialCard.js MINI_COLORS).
export const SEASON_MINI = {
  xmas: { light: { sq: '#E6F2E8', border: '#B9D6C0', black: '#8E2433' }, dark: { sq: '#20382A', border: '#355742', black: '#4A1820' } },
  halloween: { light: { sq: '#F3EAF9', border: '#D9C2E8', black: '#4A2B66' }, dark: { sq: '#2B2036', border: '#4A3860', black: '#120C18' } },
  party: { light: { sq: '#E9EFFA', border: '#BFCDEB', black: '#1E3770' }, dark: { sq: '#1D2747', border: '#33426E', black: '#0A0F1E' } },
  easter: { light: { sq: '#E8F5EA', border: '#BADCC1', black: '#2F6B40' }, dark: { sq: '#1E3324', border: '#2F5238', black: '#0B140E' } },
};

// A napi reel cikkelyes háttere (a cirkuszi kinézet), alkalmanként.
export const SEASON_DAILY = {
  xmas: { paper: '#F4FAF4', wedgeA: '#BFE3C6', wedgeB: '#F5B8BE', title: '#C8323F', date: '#2E8B4A', outline: '#16121E', card: '#FFFFFF', ink: '#1F1A2B', soft: '#4D5E52', accent: '#B32B38', tile: '#B9D6C0' },
  halloween: { paper: '#FBF4EE', wedgeA: '#F7C79A', wedgeB: '#D6C0EC', title: '#7B3FB0', date: '#D9620F', outline: '#16121E', card: '#FFFFFF', ink: '#1F1A2B', soft: '#5B4A6E', accent: '#A3470A', tile: '#D9C2E8' },
  party: { paper: '#F6F8FD', wedgeA: '#F5DC94', wedgeB: '#BFD0F5', title: '#2B55B5', date: '#B8870F', outline: '#16121E', card: '#FFFFFF', ink: '#1A2140', soft: '#4C5878', accent: '#85600C', tile: '#BFCDEB' },
  easter: { paper: '#F6FBF5', wedgeA: '#C6E8CD', wedgeB: '#F8C2D8', title: '#C2427A', date: '#2F8A47', outline: '#16121E', card: '#FFFFFF', ink: '#1F1A2B', soft: '#4D5E52', accent: '#AD366B', tile: '#BADCC1' },
  pride: {
    paper: '#FBF6FB', wedgeA: '#D7BFF2', wedgeB: '#F8B9D7', title: '#9B5FC9', date: '#E0559A', outline: '#16121E', card: '#FFFFFF', ink: '#1F1A2B', soft: '#5A5270', accent: '#8A3D74', tile: '#C9BDD9',
    wedges: '#F7A1A1 0deg 10deg, #F9C894 10deg 20deg, #F6E38E 20deg 30deg, #A8DDB3 30deg 40deg, #A9C4F4 40deg 50deg, #CDB6EE 50deg 60deg',
  },
};

// A kos képe alkalmanként: fájl (public/) és a magasság/szélesség arány (ami fölé nyúlik, kilóg).
export const SEASON_LOGO = {
  xmas: { file: 'logo-xmas-384.png', ratio: 424 / 384 },
  halloween: { file: 'logo-halloween-384.png', ratio: 1 },
  party: { file: 'logo-party-384.png', ratio: 1 },
  easter: { file: 'logo-easter-384.png', ratio: 446 / 384 },
};

// A szivárvány színei (a Pride hónap képein és videóiban).
export const RAINBOW = ['#E40303', '#FF8C00', '#FFD500', '#008026', '#004DFF', '#750787'];
