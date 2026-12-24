// Alkalmi (szezonális) kinézetek. Egy napra legfeljebb egy érvényes, a budapesti dátum dönt:
//   xmas      karácsony: december 1-25. (piros-zöld, hópelyhek, sapkás kos)
//   party     szilveszter (december 31.), újév (január 1.) és a Titkosírás születésnapja
//             (szeptember 16.): arany-kék, konfetti, bulizós kos
//   halloween október 24-31.: lila-narancs, szellemes kos
//   easter    húsvét: virágvasárnaptól húsvéthétfőig (a nyugati húsvét szerint): zöld-rózsaszín,
//             nyuszifüles kos
//   pride     június: szivárványos színek (a kos a szokásos)
// A honlapon a <html> elemre kerülő osztály (season-<név>, karácsonykor a régi xmas is) dönti el; ezt
// a fejlécben futó rövid szkript már a festés előtt beállítja (egyetlen dátumlekérdezés, utána
// egyszerű összehasonlítások, így nem lassít). Kipróbálni: ?season=<név> (vagy ?season=none).

import { todayStr } from './date.js';

export const SEASONS = ['xmas', 'party', 'halloween', 'easter', 'pride'];

// A húsvétvasárnap (Gergely-naptár, „névtelen” algoritmus): [hónap, nap].
export function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return [mo, da];
}

// A nap (ÉÉÉÉ-HH-NN) alkalmi kinézete, vagy '' ha nincs.
export function seasonFor(dateStr = todayStr()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!m) return '';
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo === 12 && d <= 25) return 'xmas';
  if ((mo === 12 && d === 31) || (mo === 1 && d === 1) || (mo === 9 && d === 16)) return 'party';
  if (mo === 10 && d >= 24) return 'halloween';
  const [em, ed] = easterSunday(y);
  const t = Date.UTC(y, mo - 1, d), e = Date.UTC(y, em - 1, ed);
  if (t >= e - 7 * 86400000 && t <= e + 86400000) return 'easter';
  if (mo === 6) return 'pride';
  return '';
}

// Képcímekben kipróbálható: ?season=<név> vagy ?season=none; a régi ?x=1 / ?x=0 a karácsonyi.
export function seasonFromUrl(url, d) {
  const sp = new URL(url).searchParams;
  const s = sp.get('season');
  if (s === 'none') return '';
  if (SEASONS.includes(s)) return s;
  const x = sp.get('x');
  if (x === '1') return 'xmas';
  if (x === '0') return '';
  return seasonFor(d);
}

// A fejléc szkriptje: ugyanaz a döntés a böngészőben, a festés előtt (a ?xmas=1/0 is működik).
export const SEASON_INLINE_JS =
  "try{var h=document.documentElement,u=new URLSearchParams(location.search),q=u.get('season'),x=u.get('xmas')," +
  "p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).split('-')," +
  "y=+p[0],m=+p[1],d=+p[2],s='';" +
  "if(m==12&&d<=25)s='xmas';else if((m==12&&d==31)||(m==1&&d==1)||(m==9&&d==16))s='party';else if(m==10&&d>=24)s='halloween';else{" +
  "var a=y%19,b=y/100|0,c=y%100,e=b%4,f=(b+8)/25|0,g=(b-f+1)/3|0,k=(19*a+b-(b/4|0)-g+15)%30,l=(32+2*e+2*(c/4|0)-k-c%4)%7,n=(a+11*k+22*l)/451|0," +
  "t=Date.UTC(y,m-1,d),E=Date.UTC(y,((k+l-7*n+114)/31|0)-1,(k+l-7*n+114)%31+1);" +
  "if(t>=E-6048e5&&t<=E+864e5)s='easter';else if(m==6)s='pride'}" +
  "if(x==='1')s='xmas';else if(x==='0')s='';if(q)s=q==='none'?'':q;" +
  "if(/^(xmas|party|halloween|easter|pride)$/.test(s)){h.classList.add('season-'+s);if(s=='xmas')h.classList.add('xmas')}}catch(e){}";
