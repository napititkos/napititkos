# A heti videó háttérzenéje: Mozart: Rondo alla Turca (KV 331, III. tétel), saját szintetizált
# zongora-előadásban. A mű és a felhasznált kotta is közkincs: Mutopia Project #108
# (https://www.mutopiaproject.org, "Placed in the public domain by the typesetter"), a forrás a
# MutopiaProject GitHub-tárolóban: ftp/MozartWA/KV331/KV331_3_RondoAllaTurca/.../KV331_3_RondoAllaTurcaNotes.ly
# A kottát csak adatként olvassuk (a LilyPond nem fut): egy kis elemző kinyeri a hangjegyeket,
# majd numpy-val zongorahangot szintetizálunk.
# Futtatás: python3 scripts/reel/make-music.py <KV331_3_RondoAllaTurcaNotes.ly> /tmp/zene.wav
#           ffmpeg -y -i /tmp/zene.wav -c:a aac -b:a 160k scripts/reel/zene.m4a
import re
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
BPM = 126  # negyed = 126 (Allegretto)
BEAT = 60 / BPM

# ---------------------------------------------------------------- kotta beolvasása (szövegként)
src = open(sys.argv[1], encoding='utf-8').read()
src = re.sub(r'%.*', '', src)


def block(name):
    """Egy `név = ... { ... }` definíció törzse (kapcsos zárójelek párosításával)."""
    m = re.search(r'^' + re.escape(name) + r'\s*=\s*([^{]*)\{', src, re.M)
    if not m:
        raise SystemExit(f'nincs ilyen blokk: {name}')
    head = m.group(1)
    i = m.end()
    depth = 1
    j = i
    while depth:
        if src[j] == '{':
            depth += 1
        elif src[j] == '}':
            depth -= 1
        j += 1
    return head.strip(), src[i:j - 1]


def expand_repeats(text):
    """\\repeat unfold|volta N { ... } → a törzs N-szer kiírva."""
    while True:
        m = re.search(r'\\repeat\s+\w+\s+(\d+)\s*\{', text)
        if not m:
            return text
        depth, j = 1, m.end()
        while depth:
            depth += {'{': 1, '}': -1}.get(text[j], 0)
            j += 1
        body = text[m.end():j - 1]
        text = text[:m.start()] + ' '.join([body] * int(m.group(1))) + text[j:]


STEP = {'c': 0, 'd': 1, 'e': 2, 'f': 3, 'g': 4, 'a': 5, 'h': 6}
SEMI = [0, 2, 4, 5, 7, 9, 11]
NOTE_RE = re.compile(r"([cdefgah])((?:is|es)*)!?([',]*)")


def pitch_of(dia, acc):
    octave, step = divmod(dia, 7)
    return 12 * (octave + 1) + SEMI[step] + acc  # dia 0 = C-1 (MIDI 0)


class Reader:
    """Hangjegyek a LilyPond szöveg egy részhalmazából: hangok, akkordok, szünetek, ritmusérték
    (pontozással, *1/2 szorzóval), előkék, << { } \\\\ { } >> többszólamúság, makrók."""

    def __init__(self, relative=None, transpose=0):
        self.rel = relative  # relatív módban az előző hang diatonikus száma
        self.tr = transpose  # abszolút módban hozzáadott oktávok
        self.dur = 1.0  # negyedben
        self.t = 0.0
        self.notes = []  # (idő negyedben, hossz negyedben, midi, előke)

    def note(self, letter, acc_s, marks):
        acc = acc_s.count('is') - acc_s.count('es')
        step = STEP[letter]
        if self.rel is None:
            dia = 7 * 3 + step + 7 * self.tr  # c = C3 (abszolút módban)
        else:
            base = self.rel
            cands = [7 * o + step for o in range(0, 10)]
            dia = min(cands, key=lambda d: abs(d - base))
        dia += 7 * (marks.count("'") - marks.count(','))
        if self.rel is not None:
            self.rel = dia
        return pitch_of(dia, acc), dia

    def parse(self, text, grace=False):
        text = expand_repeats(text)
        toks = re.findall(r'\\\\|<<|>>|\\[A-Za-z]+|\{|\}|<|>|[cdefgahrs](?:is|es)*!?[\',]*(?:\d+\.*(?:\*\d+/\d+)?)?|\d+\.*|.', text)
        i = 0
        while i < len(toks):
            tk = toks[i]
            i += 1
            if tk in ('|', ' ', '\n', '(', ')', '[', ']', '~', '-', '.', '!', '^', '_', '>') or tk.isspace():
                continue
            if tk == '\\grace':
                # { ... } előke: rövid hangok a következő hang előtt (nem visznek időt)
                j, body = self.group(toks, i)
                i = j
                save = (self.t, self.dur)
                g = Reader(self.rel, self.tr)
                g.parse(body, grace=True)
                n = len(g.notes)
                for k, (_, d, p, _) in enumerate(g.notes):
                    self.notes.append((self.t - (n - k) * 0.11, 0.11, p, True))
                if self.rel is not None and g.rel is not None:
                    self.rel = g.rel
                self.t, self.dur = save
                continue
            if tk == '<<':
                # többszólamúság: { A } \\ { B } >>
                start = self.t
                ends = []
                rel0 = self.rel
                while True:
                    while toks[i].isspace():
                        i += 1
                    if toks[i] == '>>':
                        i += 1
                        break
                    if toks[i] == '\\\\':
                        i += 1
                        continue
                    if toks[i] == '{':
                        j, body = self.group(toks, i)
                        i = j
                        self.t = start
                        self.rel = rel0 if self.rel is not None else None
                        self.parse(body)
                        ends.append(self.t)
                    elif toks[i].startswith('\\'):
                        name = toks[i][1:]
                        i += 1
                        self.t = start
                        self.macro(name)
                        ends.append(self.t)
                    else:
                        i += 1
                self.t = max(ends) if ends else start
                continue
            if tk == '<':
                # akkord
                pitches = []
                first = None
                while toks[i] != '>':
                    m = NOTE_RE.fullmatch(re.sub(r'\d.*$', '', toks[i])) if toks[i][0] in 'cdefgah' else None
                    if m:
                        p, dia = self.note(*m.groups())
                        pitches.append(p)
                        if first is None:
                            first = dia
                    i += 1
                i += 1
                if self.rel is not None and first is not None:
                    self.rel = first
                dur, i = self.read_dur(toks, i)
                for p in pitches:
                    self.notes.append((self.t, dur, p, grace))
                self.t += dur
                continue
            if tk.startswith('\\'):
                name = tk[1:]
                if name in ('accent', 'tenuto', 'trill', 'arpeggio', 'p', 'f', 'mp', 'fz', 'cresc', 'unHideNotes', 'hideNotes'):
                    continue
                self.macro(name)
                continue
            if tk == '{':
                j, body = self.group(toks, i - 1)
                i = j
                self.parse(body, grace)
                continue
            m = re.fullmatch(r"([cdefgahrs])((?:is|es)*)!?([',]*)(\d+\.*(?:\*\d+/\d+)?)?", tk)
            if m:
                letter, acc, marks, d = m.groups()
                if d:
                    self.dur = self.duration(d)
                if letter in 'rs':
                    self.t += self.dur
                    continue
                p, _ = self.note(letter, acc, marks)
                self.notes.append((self.t, self.dur, p, grace))
                self.t += self.dur
                continue
            if re.fullmatch(r'\d+\.*', tk):
                continue  # ujjrend (pl. -4)

    def macro(self, name):
        head, body = block(name)
        self.parse(body)

    @staticmethod
    def duration(d):
        m = re.fullmatch(r'(\d+)(\.*)(?:\*(\d+)/(\d+))?', d)
        base = 4 / int(m.group(1))
        tot = base
        for k in range(len(m.group(2))):
            tot += base / 2 ** (k + 1)
        if m.group(3):
            tot *= int(m.group(3)) / int(m.group(4))
        return tot

    def read_dur(self, toks, i):
        if i < len(toks) and re.fullmatch(r'\d+\.*', toks[i]):
            self.dur = self.duration(toks[i])
            return self.dur, i + 1
        return self.dur, i

    @staticmethod
    def group(toks, i):
        while toks[i] != '{':
            i += 1
        depth = 0
        j = i
        while True:
            if toks[j] == '{':
                depth += 1
            elif toks[j] == '}':
                depth -= 1
                if depth == 0:
                    break
            j += 1
        return j + 1, ''.join(toks[i + 1:j])


def section(name):
    head, body = block(name)
    rel = re.match(r"\\relative\s+([cdefgah])([',]*)", head)
    tr = re.match(r"\\transpose\s+c\s+c([',]*)", head)
    if rel:
        r = Reader(relative=7 * 3 + STEP[rel.group(1)] + 7 * (rel.group(2).count("'") - rel.group(2).count(',')))
    else:
        r = Reader(transpose=(tr.group(1).count("'") if tr else 0))
    r.parse(body)
    return r.notes, r.t


# A darab eleje, ismétlésekkel (kb. 2 perc; a videó hosszára vágjuk, a végén elhalkul).
PLAN = [
    (['righta'], ['lefta'], 2),
    (['rightb', 'rightaa'], ['leftb', 'leftaa'], 2),
    (['rightc'], ['leftc', '__a4'], 2),
    (['rightd'], ['leftd'], 2),
    (['righte'], ['lefte'], 2),
    (['rightc'], ['leftc', '__a4'], 2),
]
events = []
t0 = 0.0
for rights, lefts, rep in PLAN:
    for _ in range(rep):
        span = 0.0
        for hand, names, vel in (('r', rights, 0.9), ('l', lefts, 0.55)):
            t = 0.0
            for n in names:
                if n == '__a4':  # a bal kéz a C-részek végén: a,4
                    events.append((t0 + t, 1.0, 45, 0.55, False))
                    t += 1.0
                    continue
                notes, length = section(n)
                for (nt, d, p, g) in notes:
                    events.append((t0 + t + nt, d, p, vel * (0.6 if g else 1.0), g))
                t += length
            span = max(span, t)
        t0 += span
print(f'{len(events)} hang, {t0 * BEAT:.1f} s', file=sys.stderr)

# ---------------------------------------------------------------- zongora-szintézis
total = t0 * BEAT + 3
N = int(total * SR)
out = np.zeros(N)
rng = np.random.default_rng(3)
cache = {}


def piano(midi, length, vel):
    key = (midi, round(length, 2), round(vel, 2))
    if key in cache:
        return cache[key]
    f0 = 440 * 2 ** ((midi - 69) / 12)
    dur = min(length + 0.35, 2.5)
    n = int(dur * SR)
    t = np.arange(n) / SR
    B = 0.0004  # húr-inharmonicitás
    sig = np.zeros(n)
    for k in range(1, 13):
        fk = f0 * k * np.sqrt(1 + B * k * k)
        if fk > 12000:
            break
        amp = (1 / k ** 1.1) * (1 + 0.6 * vel * (k > 2))
        decay = 0.9 * (261 / f0) ** 0.35 / (1 + 0.35 * (k - 1))
        sig += amp * np.sin(2 * np.pi * fk * t + rng.uniform(0, 6.28)) * np.exp(-t / decay)
    # kalapácsütés
    hn = int(0.012 * SR)
    sig[:hn] += 0.25 * rng.standard_normal(hn) * np.exp(-np.arange(hn) / (0.003 * SR))
    att = np.minimum(1, t / 0.003)
    # felengedés (staccato a billentyű elengedésekor)
    rel_t = length * 0.85
    rel = np.where(t < rel_t, 1.0, np.exp(-(t - rel_t) / 0.08))
    s = sig * att * rel * vel
    cache[key] = s
    return s


for (tq, dq, p, v, g) in events:
    ts = tq * BEAT
    if ts < 0:
        continue
    s = piano(p, (0.09 if g else dq * BEAT), v)
    i = int(ts * SR)
    j = min(N, i + len(s))
    out[i:j] += s[: j - i]

# lágy terem-zengés
ir_n = int(1.4 * SR)
ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / SR / 0.35)
ir = sosfilt(butter(1, 3500, 'low', fs=SR, output='sos'), ir)
wet = fftconvolve(out, ir)[:N]
wet /= np.max(np.abs(wet)) + 1e-9
dry = out / (np.max(np.abs(out)) + 1e-9)
mix = 0.82 * dry + 0.22 * wet
mix = np.tanh(1.2 * mix)
mix /= np.max(np.abs(mix)) / 0.89
L = mix
R = np.roll(mix, int(0.008 * SR)) * 0.97 + 0.03 * mix
wavfile.write(sys.argv[2], SR, (np.stack([L, R], 1) * 32767).astype(np.int16))
print('kész:', sys.argv[2], f'{total:.1f} s', file=sys.stderr)
