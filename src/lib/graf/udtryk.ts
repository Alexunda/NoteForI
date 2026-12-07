// Regneudtryk og forskrifter, skrevet med dansk skrivemåde, fx
// "f(x) = 2 · 1,05^x". Udtrykket fortolkes og regnes ud med math.js. Både
// grafen, grafværktøjet og lommeregneren bruger filen.
//
// Skrivemåden ligner GeoGebras (projektplanen, afsnit 12), men med dansk
// decimalkomma og semikolon mellem argumenterne:
//
// - Decimalkomma og decimalpunktum virker begge: 1,05 og 1.05.
// - Funktioner med flere argumenter bruger semikolon: log(2; 8) og nroot(8; 3).
// - log og lg er titalslogaritmen og ln den naturlige logaritme, som i
//   formelsamlingen. log(b; x) er logaritmen til x med grundtallet b, som i
//   GeoGebra. (I math.js er log den naturlige logaritme, så navnene
//   oversættes her.)
// - Gange kan skrives ·, ×, * eller mellemrum eller udelades: 2x, 2 x og 2·x
//   er det samme.
// - sin, cos og tan regner i den vinkelenhed, man har valgt. asin, acos og
//   atan giver svaret i den valgte enhed, mens asind, acosd og atand altid
//   giver det i grader. 30° (eller 30 deg) er altid grader, og 2 rad er altid
//   radianer.
// - Andre bogstaver end x bliver til parametre, fx a og b i b · a^x. På en
//   graf får de hver sin skyder.
//
// Importerne slutter på .ts, så testene kan køre filen direkte i Node.

import {
  absDependencies,
  addDependencies,
  cbrtDependencies,
  compileDependencies,
  create,
  divideDependencies,
  eDependencies,
  expDependencies,
  log10Dependencies,
  logDependencies,
  multiplyDependencies,
  nthRootDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  sqrtDependencies,
  subtractDependencies,
  unaryMinusDependencies,
  unaryPlusDependencies,
  type MathNode,
} from 'mathjs/number';

// Kun de dele af math.js, der bruges, så JavaScript-filen bliver mindre.
// Vinkelfunktionerne står længere nede, fordi de afhænger af vinkelenheden.
const math = create({
  absDependencies,
  addDependencies,
  cbrtDependencies,
  compileDependencies,
  divideDependencies,
  eDependencies,
  expDependencies,
  log10Dependencies,
  logDependencies,
  multiplyDependencies,
  nthRootDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  sqrtDependencies,
  subtractDependencies,
  unaryMinusDependencies,
  unaryPlusDependencies,
});
const { ConstantNode, FunctionNode, OperatorNode, SymbolNode, parse } = math;

export type Vinkelenhed = 'grader' | 'radianer';

export interface Valg {
  /** Hvad sin, cos og tan regner i. Grafer regner altid i radianer. */
  vinkel?: Vinkelenhed;
}

/** Navne, der ikke er parametre. deg og rad er vinkelenhederne bag ° og rad. */
const KONSTANTER = new Set(['e', 'pi', 'deg', 'rad']);

/**
 * En funktion, man kan bruge: navnet i math.js eller i VINKELFUNKTIONER, og
 * hvor mange argumenter den skal have. Eksemplet står i fejlbeskeden.
 */
interface Funktion {
  navn: string;
  argumenter: [number, number];
  eksempel: string;
}

const en = (navn: string, eksempel: string): Funktion => ({ navn, argumenter: [1, 1], eksempel });

const FUNKTIONER: Record<string, Funktion> = {
  sqrt: en('sqrt', 'sqrt(9)'),
  kvrod: en('sqrt', 'kvrod(9)'),
  cbrt: en('cbrt', 'cbrt(8)'),
  nroot: { navn: 'nthRoot', argumenter: [2, 2], eksempel: 'nroot(8; 3)' },
  exp: en('exp', 'exp(2)'),
  ln: en('log', 'ln(5)'),
  log: { navn: 'log10', argumenter: [1, 2], eksempel: 'log(100) eller log(2; 8)' },
  lg: en('log10', 'lg(100)'),
  abs: en('abs', 'abs(−3)'),
  sin: en('sin', 'sin(30)'),
  cos: en('cos', 'cos(30)'),
  tan: en('tan', 'tan(30)'),
  asin: en('asin', 'asin(0,5)'),
  acos: en('acos', 'acos(0,5)'),
  atan: en('atan', 'atan(1)'),
  arcsin: en('asin', 'arcsin(0,5)'),
  arccos: en('acos', 'arccos(0,5)'),
  arctan: en('atan', 'arctan(1)'),
  asind: en('asind', 'asind(0,5)'),
  acosd: en('acosd', 'acosd(0,5)'),
  atand: en('atand', 'atand(1)'),
};

/** Vinkelfunktionerne, der afhænger af vinkelenheden */
const VINKELNAVNE = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'asind', 'acosd', 'atand']);

const GRAD = Math.PI / 180;

/**
 * sin(π) giver 1,2 · 10⁻¹⁶ og ikke 0, fordi π ikke kan skrives præcist som
 * kommatal. Fejlen vokser med vinklen. Er svaret mindre end den fejl, er det 0.
 * Små vinkler rører det ikke, så sin(10⁻²⁰) er stadig 10⁻²⁰.
 */
function rens(vaerdi: number, radianer: number): number {
  const stoej = 4 * Number.EPSILON * Math.abs(radianer);
  return Math.abs(radianer) > 1 && Math.abs(vaerdi) <= stoej ? 0 : vaerdi;
}

function sinus(v: number): number {
  return rens(Math.sin(v), v);
}
function cosinus(v: number): number {
  return rens(Math.cos(v), v);
}
function tangens(v: number): number {
  // tan(90°) findes ikke
  if (cosinus(v) === 0) return Number.NaN;
  return sinus(v) === 0 ? 0 : Math.tan(v);
}

/** Vinkelfunktionerne for hver vinkelenhed. De lægges i math.js' scope. */
function vinkelfunktioner(vinkel: Vinkelenhed): Record<string, (v: number) => number> {
  const ind = vinkel === 'grader' ? GRAD : 1;
  const ud = vinkel === 'grader' ? 1 / GRAD : 1;
  return {
    sin: (v) => sinus(v * ind),
    cos: (v) => cosinus(v * ind),
    tan: (v) => tangens(v * ind),
    asin: (v) => Math.asin(v) * ud,
    acos: (v) => Math.acos(v) * ud,
    atan: (v) => Math.atan(v) * ud,
    asind: (v) => Math.asin(v) / GRAD,
    acosd: (v) => Math.acos(v) / GRAD,
    atand: (v) => Math.atan(v) / GRAD,
  };
}

/** Hvad 1° og 1 rad er i den valgte vinkelenhed */
function enheder(vinkel: Vinkelenhed): Record<'deg' | 'rad', number> {
  return vinkel === 'grader' ? { deg: 1, rad: 1 / GRAD } : { deg: GRAD, rad: 1 };
}

/** Det, et regneudtryk kan bestå af. Fx er "a = 2" og "x > 1" ikke regneudtryk */
const REGNEUDTRYK = new Set(['OperatorNode', 'FunctionNode', 'SymbolNode', 'ConstantNode', 'ParenthesisNode']);
const REGNEARTER = new Set(['+', '-', '*', '/', '^']);

/** En parameter må hedde ét bogstav, eventuelt med et tal efter, fx a, k eller a1 */
const PARAMETERNAVN = /^[a-zA-Z][0-9]?$/;

export class UdtrykFejl extends Error {}

export interface Forskrift {
  /** Funktionens navn, fx "f", hvis forskriften startede med "f(x) =" */
  navn: string | null;
  /** Udtrykket uden "f(x) =", som det blev skrevet */
  tekst: string;
  /** Parametrene i den rækkefølge, de står i udtrykket, fx ["b", "a"] */
  parametre: string[];
  /** Funktionsværdien i x. Giver NaN, hvor funktionen ikke er defineret */
  vaerdi: (x: number, parametre?: Readonly<Record<string, number>>) => number;
  /** Udtrykket med dansk skrivemåde, hvor parametrene har fået deres værdier, fx "2 · 1,05 ^ x" */
  medVaerdier: (parametre?: Readonly<Record<string, number>>) => string;
}

/**
 * Laver dansk skrivemåde om til math.js' skrivemåde: decimalkomma bliver til
 * punktum, semikolon til komma, ·, × og − til *, * og -, og ° til deg.
 */
export function normaliser(tekst: string): string {
  return tekst
    .normalize('NFKC')
    .replace(/[·×⋅∙]/g, '*')
    .replace(/[−–]/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .replace(/°/g, ' deg ')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/;/g, ',')
    .replace(/\s+/g, ' ')
    .replace(/ ([),])/g, '$1')
    // Mellemrum mellem to tal er gange, som i GeoGebra: 2 3 er 6
    .replace(/(\d) (?=\d)/g, '$1*')
    .trim();
}

/** Deler "f(x) = 2x" op i navnet "f" og udtrykket "2x". "y = 2x" giver ikke noget navn. */
function delOp(tekst: string): { navn: string | null; udtryk: string } {
  const funktion = /^\s*([a-zA-Z][a-zA-Z0-9]*)\s*\(\s*x\s*\)\s*=(.*)$/s.exec(tekst);
  if (funktion) return { navn: funktion[1], udtryk: funktion[2] };
  const y = /^\s*y\s*=(.*)$/s.exec(tekst);
  if (y) return { navn: null, udtryk: y[1] };
  return { navn: null, udtryk: tekst };
}

interface Oversat {
  /** Udtrykket, som det blev skrevet, bare læst af math.js */
  knude: MathNode;
  /** Udtrykket med math.js' navne og vinkelenhederne sat ind */
  oversat: MathNode;
  /** De bogstaver, der ikke er funktioner eller konstanter, fx x og a */
  symboler: string[];
  /** Om udtrykket bruger vinkler, så svaret afhænger af vinkelenheden */
  brugerVinkler: boolean;
}

/**
 * Læser et udtryk og oversætter det til math.js. Kaster en UdtrykFejl med en
 * dansk forklaring, hvis det ikke kan læses.
 */
function oversaet(udtryk: string, vinkel: Vinkelenhed): Oversat {
  const vist = udtryk.trim();
  let knude: MathNode;
  try {
    knude = parse(normaliser(udtryk));
  } catch {
    throw new UdtrykFejl(`"${vist}" kan ikke læses. Tjek parenteser og tegn.`);
  }

  const enhed = enheder(vinkel);
  let brugerVinkler = false;
  // transform går ikke ned i en node, der er erstattet, så argumenterne
  // oversættes for sig, fx ln inde i log(ln(x))
  const oversaetNode = (node: MathNode): MathNode => {
    if (node instanceof SymbolNode && (node.name === 'deg' || node.name === 'rad')) {
      brugerVinkler = true;
      return new ConstantNode(enhed[node.name]);
    }
    if (!(node instanceof FunctionNode)) return node;
    const navn = node.fn instanceof SymbolNode ? node.fn.name : '';
    const funktion = FUNKTIONER[navn];
    if (!funktion) throw new UdtrykFejl(`Funktionen "${navn}" kendes ikke.`);
    const [min, maks] = funktion.argumenter;
    if (node.args.length < min || node.args.length > maks) {
      const antal = min === maks ? (min === 1 ? 'ét tal' : `${min} tal adskilt af semikolon`) : 'ét eller to tal';
      throw new UdtrykFejl(`${navn} skal have ${antal}, fx ${funktion.eksempel}.`);
    }
    if (VINKELNAVNE.has(funktion.navn)) brugerVinkler = true;
    const args = node.args.map((arg) => arg.transform(oversaetNode));
    // log(b; x) er logaritmen med grundtallet b, som i GeoGebra. I math.js er
    // det log(x, b)
    if (navn === 'log' && args.length === 2) return new FunctionNode(new SymbolNode('log'), [args[1], args[0]]);
    return new FunctionNode(new SymbolNode(funktion.navn), args);
  };
  const oversat = knude.transform(oversaetNode);

  const symboler: string[] = [];
  oversat.traverse((node, _sti, foraelder) => {
    if (!REGNEUDTRYK.has(node.type) || (node instanceof OperatorNode && !REGNEARTER.has(node.op))) {
      throw new UdtrykFejl(`"${vist}" er ikke et regneudtryk.`);
    }
    if (!(node instanceof SymbolNode)) return;
    if (foraelder instanceof FunctionNode && foraelder.fn === node) return;
    const symbol = node.name;
    if (KONSTANTER.has(symbol)) return;
    if (FUNKTIONER[symbol]) {
      throw new UdtrykFejl(`Sæt parentes om det, ${symbol} skal regnes af, fx ${FUNKTIONER[symbol].eksempel}.`);
    }
    if (symbol !== 'x' && !PARAMETERNAVN.test(symbol)) {
      throw new UdtrykFejl(`"${symbol}" kendes ikke. Skriv gange mellem bogstaver, fx a·x i stedet for ax.`);
    }
    if (!symboler.includes(symbol)) symboler.push(symbol);
  });

  return { knude, oversat, symboler, brugerVinkler };
}

/** Et scope til math.js med vinkelfunktionerne i den valgte enhed */
function nytScope(vinkel: Vinkelenhed): Map<string, unknown> {
  return new Map<string, unknown>(Object.entries(vinkelfunktioner(vinkel)));
}

/**
 * Fortolker en forskrift. Kaster en UdtrykFejl med en dansk forklaring, hvis
 * den ikke kan læses. Grafer regner i radianer, medmindre andet er valgt.
 */
export function fortolk(tekst: string, valg: Valg = {}): Forskrift {
  const vinkel = valg.vinkel ?? 'radianer';
  const { navn, udtryk } = delOp(tekst);
  if (udtryk.trim() === '') throw new UdtrykFejl('Skriv en forskrift, fx 2x + 1.');

  const { knude, oversat, symboler } = oversaet(udtryk, vinkel);
  const parametre = symboler.filter((s) => s !== 'x');
  const kode = oversat.compile();
  const scope = nytScope(vinkel);
  return {
    navn,
    tekst: udtryk.trim(),
    parametre,
    medVaerdier(vaerdier = {}) {
      const udfyldt = knude.transform((node) =>
        node instanceof SymbolNode && parametre.includes(node.name)
          ? new ConstantNode(Number((vaerdier[node.name] ?? 1).toPrecision(6)))
          : node,
      );
      return udfyldt
        .toString({ implicit: 'show' })
        .replace(/, /g, '; ')
        .replace(/(\d)\.(\d)/g, '$1,$2')
        .replace(/ \* /g, ' · ')
        .replace(/-/g, '−');
    },
    vaerdi(x, vaerdier = {}) {
      for (const p of parametre) scope.set(p, vaerdier[p] ?? 1);
      scope.set('x', x);
      try {
        const resultat: unknown = kode.evaluate(scope);
        return typeof resultat === 'number' ? resultat : Number.NaN;
      } catch {
        return Number.NaN;
      }
    },
  };
}

export interface Resultat {
  /** Svaret. NaN, hvis det ikke er defineret, fx sqrt(−1) */
  vaerdi: number;
  /** Om svaret afhænger af vinkelenheden, så den skal stå ved svaret */
  brugerVinkler: boolean;
}

/**
 * Regner et udtryk med tal ud til lommeregneren, fx "2 · sin(30)". Et "=" til
 * sidst springes over. Kaster en UdtrykFejl, hvis udtrykket ikke kan læses
 * eller indeholder x eller andre bogstaver.
 */
export function regnUd(tekst: string, valg: Valg = {}): Resultat {
  const vinkel = valg.vinkel ?? 'radianer';
  const udtryk = tekst.replace(/=\s*$/, '');
  if (udtryk.trim() === '') throw new UdtrykFejl('Skriv et regnestykke, fx 2 + 3 · 4.');
  if (udtryk.includes('=')) throw new UdtrykFejl('Skriv kun regnestykket, uden lighedstegn.');

  const { oversat, symboler, brugerVinkler } = oversaet(udtryk, vinkel);
  if (symboler.length > 0) {
    throw new UdtrykFejl(
      `Lommeregneren regner kun med tal, så den kender ikke "${symboler[0]}". Forskrifter med x kan du tegne i grafværktøjet.`,
    );
  }
  let vaerdi = Number.NaN;
  try {
    const resultat: unknown = oversat.compile().evaluate(nytScope(vinkel));
    if (typeof resultat === 'number') vaerdi = resultat;
  } catch {
    // Fx nroot(−8; 2). Svaret er ikke defineret
  }
  return { vaerdi, brugerVinkler };
}
