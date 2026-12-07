// Numerisk analyse til grafværktøjet: nulpunkter, skæringspunkter, lokale
// maksima og minima og tangenter. Alt findes i et interval, normalt det
// udsnit af x-aksen, grafen viser. Svarene er tilnærmede.
//
// Metoden: Funktionen regnes ud i mange jævnt fordelte punkter. Hvor
// fortegnet skifter, ligger der et nulpunkt, som findes ved at halvere
// intervallet igen og igen. Hvor funktionen vender, ligger der et maksimum
// eller minimum, som findes ved gyldent snit. Hældningen i et punkt findes
// med en central differenskvotient.

export type Funktion = (x: number) => number;

/** Så mange intervaller deles x-aksen i, når der ledes */
const ANTAL = 2000;

/** Det gyldne snit, 0,618… */
const GYLDEN = (Math.sqrt(5) - 1) / 2;

function net(f: Funktion, a: number, b: number, antal: number): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= antal; i++) {
    const x = a + (i / antal) * (b - a);
    xs.push(x);
    ys.push(f(x));
  }
  return { xs, ys };
}

/** Halverer [a; b], hvor f(a) og f(b) har hvert sit fortegn, til nulpunktet er fundet */
function halver(f: Funktion, a: number, b: number, fa: number): number {
  let venstre = a;
  let hoejre = b;
  let fVenstre = fa;
  for (let i = 0; i < 200; i++) {
    const midt = (venstre + hoejre) / 2;
    if (midt === venstre || midt === hoejre) break;
    const fMidt = f(midt);
    if (fMidt === 0) return midt;
    if (Math.sign(fMidt) === Math.sign(fVenstre)) {
      venstre = midt;
      fVenstre = fMidt;
    } else {
      hoejre = midt;
    }
  }
  return (venstre + hoejre) / 2;
}

/** Finder det x i [a; b], hvor g er størst, med gyldent snit */
function stoerst(g: Funktion, a: number, b: number): number {
  let venstre = a;
  let hoejre = b;
  let x1 = hoejre - GYLDEN * (hoejre - venstre);
  let x2 = venstre + GYLDEN * (hoejre - venstre);
  let g1 = g(x1);
  let g2 = g(x2);
  for (let i = 0; i < 200 && hoejre - venstre > 1e-15 * (Math.abs(venstre) + Math.abs(hoejre) + 1e-300); i++) {
    if (g1 < g2) {
      venstre = x1;
      x1 = x2;
      g1 = g2;
      x2 = venstre + GYLDEN * (hoejre - venstre);
      g2 = g(x2);
    } else {
      hoejre = x2;
      x2 = x1;
      g2 = g1;
      x1 = hoejre - GYLDEN * (hoejre - venstre);
      g1 = g(x1);
    }
  }
  return (venstre + hoejre) / 2;
}

/** Fjerner tal, der ligger tættere på hinanden end `afstand`, og sorterer */
function unikke(tal: number[], afstand: number): number[] {
  const sorteret = [...tal].sort((p, q) => p - q);
  const ud: number[] = [];
  for (const t of sorteret) {
    if (ud.length === 0 || t - ud[ud.length - 1] > afstand) ud.push(t);
  }
  return ud;
}

/**
 * Små afrundingsfejl omkring 0 bliver til 0, så fx −0,0000000105 ikke vises.
 * Halvering finder x meget præcist, men gyldent snit kun med ca. 8 cifre i
 * forhold til intervallets bredde, så der bruges en større graense til det.
 */
const PRAECIS = 1e-12;
const GYLDENT_SNIT = 1e-7;

function rund(x: number, bredde: number, graense = PRAECIS): number {
  return Math.abs(x) < graense * bredde ? 0 : x;
}

/**
 * Nulpunkterne for f i [a; b], sorteret. Et fortegnsskift ved en lodret
 * asymptote (fx 1/x i 0) er ikke et nulpunkt. Nulpunkter, hvor grafen kun
 * rører x-aksen (fx x² i 0), findes også.
 */
export function nulpunkter(f: Funktion, a: number, b: number, antal = ANTAL): number[] {
  const { xs, ys } = net(f, a, b, antal);
  const bredde = b - a;
  const fundne: number[] = [];
  let skala = 0;
  for (const y of ys) if (Number.isFinite(y)) skala = Math.max(skala, Math.abs(y));
  const tolerance = 1e-10 * Math.max(1, skala);

  for (let i = 0; i < antal; i++) {
    const y0 = ys[i];
    const y1 = ys[i + 1];
    if (y0 === 0) fundne.push(xs[i]);
    if (!Number.isFinite(y0) || !Number.isFinite(y1) || y0 === 0 || y1 === 0) continue;
    if (Math.sign(y0) !== Math.sign(y1)) {
      const x = halver(f, xs[i], xs[i + 1], y0);
      // Ved en asymptote bliver |f| større og ikke mindre
      if (Math.abs(f(x)) < Math.min(Math.abs(y0), Math.abs(y1))) fundne.push(rund(x, bredde));
    }
  }
  if (ys[antal] === 0) fundne.push(xs[antal]);

  // Nulpunkter uden fortegnsskift: |f| har et lokalt minimum, der er 0
  for (let i = 1; i < antal; i++) {
    const [y0, y1, y2] = [ys[i - 1], ys[i], ys[i + 1]];
    if (![y0, y1, y2].every(Number.isFinite) || y1 === 0) continue;
    if (Math.sign(y0) !== Math.sign(y1) || Math.sign(y1) !== Math.sign(y2)) continue;
    if (!(Math.abs(y1) <= Math.abs(y0) && Math.abs(y1) <= Math.abs(y2))) continue;
    const x = stoerst((t) => -Math.abs(f(t)), xs[i - 1], xs[i + 1]);
    if (Math.abs(f(x)) <= tolerance) fundne.push(rund(x, bredde, GYLDENT_SNIT));
  }

  return unikke(fundne, bredde * 1e-7);
}

export interface Punkt {
  x: number;
  y: number;
}

/** Skæringspunkterne mellem graferne for f og g i [a; b] */
export function skaeringspunkter(f: Funktion, g: Funktion, a: number, b: number, antal = ANTAL): Punkt[] {
  return nulpunkter((x) => f(x) - g(x), a, b, antal).map((x) => ({ x, y: f(x) }));
}

export interface Ekstremum extends Punkt {
  type: 'maksimum' | 'minimum';
}

/**
 * De lokale maksima og minima for f i det indre af [a; b], sorteret efter x.
 * Et punkt, hvor grafen går mod uendelig (fx 1/x² i 0), er ikke et maksimum.
 */
export function ekstrema(f: Funktion, a: number, b: number, antal = ANTAL): Ekstremum[] {
  const { xs, ys } = net(f, a, b, antal);
  const ud: Ekstremum[] = [];
  for (let i = 1; i < antal; i++) {
    const [y0, y1, y2] = [ys[i - 1], ys[i], ys[i + 1]];
    if (![y0, y1, y2].every(Number.isFinite)) continue;
    let type: Ekstremum['type'] | null = null;
    // Et fladt stykke tæller med i den ene side, så toppen findes én gang
    if (y1 > y0 && y1 >= y2) type = 'maksimum';
    else if (y1 < y0 && y1 <= y2) type = 'minimum';
    if (!type) continue;
    if (y1 === y2) {
      // Er grafen flad herfra, er det ikke en top, fx for en konstant funktion
      let j = i + 1;
      while (j < antal && ys[j] === y1) j++;
      if (j >= antal || (type === 'maksimum' ? ys[j] > y1 : ys[j] < y1)) continue;
    }
    const fortegn = type === 'maksimum' ? 1 : -1;
    const x = stoerst((t) => fortegn * f(t), xs[i - 1], xs[i + 1]);
    const y = f(x);
    // En top på en glat graf ligger tæt på det bedste af nettets punkter.
    // Ved en asymptote er den meget højere
    const spring = Math.max(Math.abs(y1 - y0), Math.abs(y1 - y2));
    if (!Number.isFinite(y) || Math.abs(y - y1) > 4 * spring + 1e-12 * Math.abs(y1)) continue;
    const xRund = rund(x, b - a, GYLDENT_SNIT);
    ud.push({ x: xRund, y: xRund === x ? y : f(xRund), type });
  }
  // Samme top fundet fra to sider af nettet
  return ud.filter((e, i) => i === 0 || e.x - ud[i - 1].x > (b - a) * 1e-7 || e.type !== ud[i - 1].type);
}

export interface Tangent {
  x0: number;
  y0: number;
  /** Hældningen f'(x0) */
  a: number;
  /** Skæringen med y-aksen, så tangenten er y = a · x + b */
  b: number;
}

/**
 * Tangenten til grafen for f i x0, eller null, hvis f ikke er defineret der,
 * eller hvis grafen har et knæk (fx |x| i 0) eller er lodret.
 */
export function tangent(f: Funktion, x0: number): Tangent | null {
  const y0 = f(x0);
  if (!Number.isFinite(y0)) return null;
  const skala = Math.max(1, Math.abs(x0));

  // Knæk: hældningen lige til venstre og lige til højre er forskellig
  const k = 1e-6 * skala;
  const hoejre = (f(x0 + k) - y0) / k;
  const venstre = (y0 - f(x0 - k)) / k;
  if (!Number.isFinite(hoejre) || !Number.isFinite(venstre)) return null;
  if (Math.abs(hoejre - venstre) > 1e-3 * (1 + Math.abs(hoejre) + Math.abs(venstre))) return null;

  // Central differenskvotient med to skridt, kombineret, så fejlen bliver lille
  const h = 1e-3 * skala;
  const d = (t: number) => (f(x0 + t) - f(x0 - t)) / (2 * t);
  const a = (4 * d(h / 2) - d(h)) / 3;
  if (!Number.isFinite(a)) return null;
  return { x0, y0, a, b: y0 - a * x0 };
}
