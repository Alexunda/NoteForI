// Regression til grafværktøjet. Modellerne er dem, vejledningen til
// matematik A (s. 15) nævner: lineære funktioner, eksponentialfunktioner,
// potensfunktioner, andengradspolynomier og sinus og cosinus (en cosinus er
// en sinus, der er forskudt vandret). Afvigelserne er formel (119)–(121) i
// formelsamlingen.
//
// Modellerne regnes, som GeoGebra gør det, så tallene passer med det, eleven
// ser der:
// - lineær (FitLine) og andengrads (FitPoly) med mindste kvadraters metode
// - eksponentiel (FitGrowth) og potens (FitPow) med mindste kvadraters
//   metode på logaritmerne, altså på ln(y) mod x og ln(y) mod ln(x)
// - sinus (FitSin) med mindste kvadraters metode. For hver mulig ω er resten
//   lineær, så ω findes ved at prøve mange værdier og finde den bedste.

export type Modeltype = 'lineaer' | 'eksponentiel' | 'potens' | 'andengrad' | 'sinus';

export interface Datapunkt {
  x: number;
  y: number;
}

export interface Model {
  type: Modeltype;
  /** Parametrene med de navne, formelsamlingen bruger, fx { a, b } */
  parametre: Record<string, number>;
  f: (x: number) => number;
}

export class RegressionFejl extends Error {}

// ---------- Data fra et regneark ----------

export interface Data {
  punkter: Datapunkt[];
  /** Kolonnernes overskrifter, hvis der var en overskriftslinje */
  overskrift: [string, string] | null;
  /** Fejl med linjenummer. Er der fejl, bruges dataene ikke */
  fejl: string[];
  /** Fx at kun de to første kolonner bruges */
  noter: string[];
}

/**
 * Læser et tal med decimalkomma eller decimalpunktum. "1.234,5" og "1,5E+03"
 * virker også. Giver NaN, hvis det ikke er et tal.
 */
export function laesTal(tekst: string): number {
  let t = tekst.trim().replace(/[−–]/g, '-').replace(/\s/g, '');
  if (t === '') return Number.NaN;
  // Både punktum og komma: punktum skiller tusinder, og komma er decimalkomma
  if (t.includes('.') && t.includes(',')) t = t.replace(/\./g, '');
  t = t.replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return Number.NaN;
  return Number(t);
}

/** Deler en linje op i felter ved tabulator, semikolon eller mellemrum. Tomme felter til sidst fjernes */
function felter(linje: string): string[] {
  let dele: string[];
  if (linje.includes('\t')) dele = linje.split('\t');
  else if (linje.includes(';')) dele = linje.split(';');
  else dele = linje.trim().split(/\s+/);
  dele = dele.map((f) => f.trim());
  // Kommasepareret med decimalpunktum, fx "1.5,2.5" fra et engelsk regneark
  if (dele.length === 1 && dele[0].includes('.') && dele[0].includes(',')) {
    const kommasepareret = dele[0].split(',');
    if (kommasepareret.every((f) => /^[-−+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(f))) dele = kommasepareret;
  }
  while (dele.length > 0 && dele[dele.length - 1] === '') dele.pop();
  return dele;
}

/**
 * Læser to kolonner med x og y, fx indsat fra et regneark. Kolonnerne må være
 * skilt med tabulator, semikolon eller mellemrum. En første linje med tekst
 * er en overskrift. To lange rækker (som tabellen i formelsamlingens formel
 * (114)) vendes, så første række er x og anden række er y.
 */
export function laesData(tekst: string): Data {
  const fejl: string[] = [];
  const noter: string[] = [];
  let raekker = tekst
    .split(/\r?\n/)
    .map((linje, i) => ({ nr: i + 1, felter: felter(linje) }))
    .filter((r) => r.felter.length > 0);

  // En vandret tabel: to rækker med mindst tre felter
  if (raekker.length === 2 && raekker.every((r) => r.felter.length >= 3)) {
    const [xs, ys] = raekker.map((r) => r.felter);
    const laengde = Math.max(xs.length, ys.length);
    raekker = Array.from({ length: laengde }, (_, i) => ({
      nr: i + 1,
      felter: [xs[i] ?? '', ys[i] ?? ''],
    }));
    noter.push('Tabellen står vandret, så første række er brugt som x og anden række som y.');
  }

  let overskrift: [string, string] | null = null;
  const forste = raekker[0];
  if (forste && forste.felter.slice(0, 2).every((f) => Number.isNaN(laesTal(f)))) {
    overskrift = [forste.felter[0] ?? 'x', forste.felter[1] ?? 'y'];
    raekker = raekker.slice(1);
  }

  const punkter: Datapunkt[] = [];
  let flereKolonner = false;
  for (const { nr, felter: f } of raekker) {
    if (f.length < 2) {
      fejl.push(`Linje ${nr} har kun ét tal. Hver linje skal have et x og et y.`);
      continue;
    }
    if (f.length > 2) flereKolonner = true;
    const x = laesTal(f[0]);
    const y = laesTal(f[1]);
    if (Number.isNaN(x)) fejl.push(`Linje ${nr}: "${f[0]}" er ikke et tal.`);
    if (Number.isNaN(y)) fejl.push(`Linje ${nr}: "${f[1]}" er ikke et tal.`);
    if (!Number.isNaN(x) && !Number.isNaN(y)) punkter.push({ x, y });
  }
  if (flereKolonner) noter.push('Der er mere end to kolonner, så kun de to første er brugt.');
  return { punkter, overskrift, fejl, noter };
}

// ---------- Mindste kvadraters metode ----------

/** Løser A · v = b med Gauss-elimination. Giver null, hvis A er singulær */
function loes(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((raekke, i) => [...raekke, b[i]]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    if (Math.abs(M[p][k]) < 1e-12) return null;
    [M[k], M[p]] = [M[p], M[k]];
    for (let i = k + 1; i < n; i++) {
      const faktor = M[i][k] / M[k][k];
      for (let j = k; j <= n; j++) M[i][j] -= faktor * M[k][j];
    }
  }
  const v = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) sum -= M[i][j] * v[j];
    v[i] = sum / M[i][i];
  }
  return v;
}

/**
 * Mindste kvadraters metode for y ≈ c0 · g0(x) + c1 · g1(x) + …. Giver
 * koefficienterne og summen af de kvadrerede afvigelser, eller null.
 */
function mindsteKvadrater(
  punkter: readonly Datapunkt[],
  basis: readonly ((x: number) => number)[],
): { c: number[]; sum: number } | null {
  const n = basis.length;
  const A = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const b = new Array<number>(n).fill(0);
  for (const { x, y } of punkter) {
    const g = basis.map((fn) => fn(x));
    for (let i = 0; i < n; i++) {
      b[i] += g[i] * y;
      for (let j = 0; j < n; j++) A[i][j] += g[i] * g[j];
    }
  }
  const c = loes(A, b);
  if (!c) return null;
  let sum = 0;
  for (const { x, y } of punkter) {
    const model = basis.reduce((s, fn, i) => s + c[i] * fn(x), 0);
    sum += (y - model) ** 2;
  }
  return { c, sum };
}

/** Lineær regression y ≈ a · x + b. x centreres, så store x (fx årstal) ikke giver afrundingsfejl */
function linje(punkter: readonly Datapunkt[]): { a: number; b: number } {
  const n = punkter.length;
  const mx = punkter.reduce((s, p) => s + p.x, 0) / n;
  const my = punkter.reduce((s, p) => s + p.y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const { x, y } of punkter) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
  }
  const a = sxy / sxx;
  return { a, b: my - a * mx };
}

function antalForskelligeX(punkter: readonly Datapunkt[]): number {
  return new Set(punkter.map((p) => p.x)).size;
}

// ---------- Modellerne ----------

const NAVN: Record<Modeltype, string> = {
  lineaer: 'En lineær model',
  eksponentiel: 'En eksponentiel model',
  potens: 'En potensmodel',
  andengrad: 'Et andengradspolynomium',
  sinus: 'En sinusmodel',
};

/** Hvor mange punkter med forskellige x hver model mindst skal have */
export const MINDST: Record<Modeltype, number> = {
  lineaer: 2,
  eksponentiel: 2,
  potens: 2,
  andengrad: 3,
  sinus: 4,
};

/** Laver regression. Kaster en RegressionFejl med en dansk forklaring, hvis det ikke kan lade sig gøre */
export function regression(type: Modeltype, punkter: readonly Datapunkt[]): Model {
  const forskellige = antalForskelligeX(punkter);
  if (forskellige < MINDST[type]) {
    throw new RegressionFejl(
      `${NAVN[type]} kræver mindst ${MINDST[type]} punkter med forskellige x-værdier. Du har ${forskellige}.`,
    );
  }
  const model = beregn(type, punkter);
  // Fx en potensmodel på årstal, hvor b bliver så lille, at computeren regner den som 0
  const bPositiv = type !== 'eksponentiel' && type !== 'potens' ? true : model.parametre.b > 0;
  const ok =
    bPositiv &&
    Object.values(model.parametre).every(Number.isFinite) &&
    punkter.every((p) => Number.isFinite(model.f(p.x)));
  if (!ok) {
    throw new RegressionFejl(
      `${NAVN[type]} kan ikke regnes ud med så store eller små tal. Prøv at gøre x-værdierne mindre, fx ved at tælle år fra det første årstal.`,
    );
  }
  return model;
}

function beregn(type: Modeltype, punkter: readonly Datapunkt[]): Model {
  switch (type) {
    case 'lineaer': {
      const { a, b } = linje(punkter);
      return { type, parametre: { a, b }, f: (x) => a * x + b };
    }
    case 'eksponentiel': {
      if (punkter.some((p) => p.y <= 0)) {
        throw new RegressionFejl('En eksponentiel model kræver, at alle y-værdier er positive.');
      }
      const l = linje(punkter.map((p) => ({ x: p.x, y: Math.log(p.y) })));
      const a = Math.exp(l.a);
      const b = Math.exp(l.b);
      return { type, parametre: { b, a }, f: (x) => b * a ** x };
    }
    case 'potens': {
      if (punkter.some((p) => p.x <= 0 || p.y <= 0)) {
        throw new RegressionFejl('En potensmodel kræver, at alle x-værdier og y-værdier er positive.');
      }
      const l = linje(punkter.map((p) => ({ x: Math.log(p.x), y: Math.log(p.y) })));
      const a = l.a;
      const b = Math.exp(l.b);
      return { type, parametre: { b, a }, f: (x) => b * x ** a };
    }
    case 'andengrad': {
      // Regnes i t = (x − m) / s og ganges ud bagefter
      const xs = punkter.map((p) => p.x);
      const m = xs.reduce((s, x) => s + x, 0) / xs.length;
      const s = Math.max(...xs.map((x) => Math.abs(x - m))) || 1;
      const t = (x: number) => (x - m) / s;
      const lk = mindsteKvadrater(punkter, [(x) => t(x) ** 2, (x) => t(x), () => 1]);
      if (!lk) throw new RegressionFejl('Andengradspolynomiet kunne ikke findes. Tjek dataene.');
      const [p, q, r] = lk.c;
      const a = p / s ** 2;
      const b = q / s - (2 * p * m) / s ** 2;
      const c = (p * m ** 2) / s ** 2 - (q * m) / s + r;
      return { type, parametre: { a, b, c }, f: (x) => a * x ** 2 + b * x + c };
    }
    case 'sinus':
      return sinus(punkter);
  }
}

/**
 * Sinusregression f(x) = A · sin(ω · x + φ) + d. For et fast ω er
 * modellen p · sin(ω · x) + q · cos(ω · x) + d lineær i p, q og d. ω prøves i
 * mange værdier, fra en halv periode over hele datasættet op til den
 * hurtigste svingning, punkterne kan vise, og den bedste findes præcist med
 * gyldent snit. Så er A = √(p² + q²) og φ vinklen med cos φ = p/A og sin φ = q/A.
 */
function sinus(punkter: readonly Datapunkt[]): Model {
  const ys = punkter.map((p) => p.y);
  if (Math.max(...ys) === Math.min(...ys)) {
    throw new RegressionFejl('Dataene svinger ikke, så en sinusmodel passer ikke.');
  }
  const xs = [...new Set(punkter.map((p) => p.x))].sort((a, b) => a - b);
  const spaend = xs[xs.length - 1] - xs[0];
  let mindsteAfstand = Infinity;
  for (let i = 1; i < xs.length; i++) mindsteAfstand = Math.min(mindsteAfstand, xs[i] - xs[i - 1]);
  const omegaMin = (0.8 * Math.PI) / spaend;
  const omegaMaks = Math.PI / mindsteAfstand;

  const forsoeg = (omega: number) =>
    mindsteKvadrater(punkter, [(x) => Math.sin(omega * x), (x) => Math.cos(omega * x), () => 1]);
  const fejl = (omega: number) => forsoeg(omega)?.sum ?? Infinity;

  const antal = 4000;
  const trin = (omegaMaks - omegaMin) / antal;
  let bedste = omegaMin;
  let bedsteFejl = Infinity;
  for (let i = 0; i <= antal; i++) {
    const omega = omegaMin + i * trin;
    const e = fejl(omega);
    if (e < bedsteFejl) {
      bedsteFejl = e;
      bedste = omega;
    }
  }

  // Gyldent snit omkring den bedste
  const gylden = (Math.sqrt(5) - 1) / 2;
  let venstre = Math.max(omegaMin, bedste - trin);
  let hoejre = Math.min(omegaMaks, bedste + trin);
  for (let i = 0; i < 100; i++) {
    const o1 = hoejre - gylden * (hoejre - venstre);
    const o2 = venstre + gylden * (hoejre - venstre);
    if (fejl(o1) < fejl(o2)) hoejre = o2;
    else venstre = o1;
  }
  const omega = (venstre + hoejre) / 2;
  const lk = forsoeg(omega);
  if (!lk || !Number.isFinite(lk.sum)) {
    throw new RegressionFejl('Sinusmodellen kunne ikke findes. Har dataene mindst to toppe eller bunde?');
  }
  const [p, q, d] = lk.c;
  const A = Math.hypot(p, q);
  if (!(A > 1e-9 * (Math.max(...ys) - Math.min(...ys)))) throw new RegressionFejl('Dataene svinger ikke, så en sinusmodel passer ikke.');
  const phi = Math.atan2(q, p);
  return { type: 'sinus', parametre: { A, omega, phi, d }, f: (x) => A * Math.sin(omega * x + phi) + d };
}

// ---------- Afvigelser ----------

export interface Afvigelse extends Datapunkt {
  /** Modelværdien f(x), formel (119) */
  model: number;
  /** Den absolutte afvigelse y − f(x), formel (120) */
  absolut: number;
  /** Den relative afvigelse (y − f(x)) / f(x), formel (121). NaN, hvis f(x) = 0 */
  relativ: number;
}

export function afvigelser(model: Model, punkter: readonly Datapunkt[]): Afvigelse[] {
  return punkter.map(({ x, y }) => {
    const m = model.f(x);
    const absolut = y - m;
    return { x, y, model: m, absolut, relativ: m === 0 ? Number.NaN : absolut / m };
  });
}

// ---------- Visning ----------

/** Et tal med `cifre` betydende cifre, dog altid alle cifre før kommaet */
function kort(tal: number, cifre: number): number {
  if (tal === 0 || !Number.isFinite(tal)) return tal;
  const heleCifre = Math.floor(Math.log10(Math.abs(tal))) + 1;
  return Number(tal.toPrecision(Math.min(21, Math.max(cifre, heleCifre))));
}

/** Tal til en forskrift med decimalkomma og −, fx "−0,25" */
function dansk(tal: number): string {
  return String(tal).replace('.', ',').replace(/-/g, '−').replace(/e\+?(−?\d+)/, ' · 10^($1)');
}

/** En parameter til visning, fx "1,231" eller "−0,25" */
export function parameterTekst(tal: number, cifre = 4): string {
  return dansk(kort(tal, cifre));
}

/** + eller − foran et led, fx " − 3" eller " + 3" */
function led(tal: number): string {
  return tal < 0 ? ` − ${dansk(-tal)}` : ` + ${dansk(tal)}`;
}

/**
 * Modellens forskrift med dansk skrivemåde, fx "1,31 · 1,23^x". Med få cifre
 * er den til at læse, med mange kan den tegnes præcist i grafværktøjet.
 */
export function forskrift(model: Model, cifre = 4): string {
  const p = Object.fromEntries(Object.entries(model.parametre).map(([k, v]) => [k, kort(v, cifre)]));
  switch (model.type) {
    case 'lineaer':
      return `${dansk(p.a)} · x${led(p.b)}`;
    case 'eksponentiel':
      return `${dansk(p.b)} · ${p.a < 0 ? `(${dansk(p.a)})` : dansk(p.a)}^x`;
    case 'potens':
      return `${dansk(p.b)} · x^${p.a < 0 ? `(${dansk(p.a)})` : dansk(p.a)}`;
    case 'andengrad':
      return `${dansk(p.a)} · x^2${led(p.b)} · x${led(p.c)}`;
    case 'sinus':
      return `${dansk(p.A)} · sin(${dansk(p.omega)} · x${led(p.phi)})${led(p.d)}`;
  }
}

/** Parametrene i den rækkefølge, de står i formlen, med deres navne til visning */
export const PARAMETERNAVNE: Record<Modeltype, [string, string][]> = {
  lineaer: [
    ['a', 'a'],
    ['b', 'b'],
  ],
  eksponentiel: [
    ['b', 'b'],
    ['a', 'a'],
  ],
  potens: [
    ['b', 'b'],
    ['a', 'a'],
  ],
  andengrad: [
    ['a', 'a'],
    ['b', 'b'],
    ['c', 'c'],
  ],
  sinus: [
    ['A', 'A'],
    ['omega', 'ω'],
    ['phi', 'φ'],
    ['d', 'd'],
  ],
};
