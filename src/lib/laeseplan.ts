// Logikken bag læseplanen (/vaerktoejer/laeseplan/). Eleven vælger en
// eksamen (fra nedtællingen eller en dato) og forløb fra pensumtjeklisten.
// Siden fordeler så forløbene over dagene frem til eksamen:
//
// - Forløb, der ikke er i gang (rød), kommer først, så dem, der er i gang
//   (gul), og til sidst dem, der er klar (grøn). Ellers følges rækkefølgen
//   i pensumtjeklisten.
// - Er der dage nok, er dagen før eksamen sat af til et overblik over alle
//   forløb, og de røde og gule forløb kommer igen én gang efter den første
//   gennemgang.
// - Er der flere forløb end dage, kommer der flere forløb på samme dag.
//
// Det er værktøjets egen måde at fordele på og ikke en regel fra en kilde.
// Planen gemmes under gh:v1:laeseplan, og den ændrer sig ikke af sig selv.
// Eleven kan lave den igen, fx når status i pensumtjeklisten har ændret sig.
//
// Funktionerne er rene, så de kan testes med `npm test`.

import { dageTil, erDato, plusDage } from './dato.ts';
import type { Status } from './pensum.ts';

export const MAKS_PLANER = 10;
/** En plan kan højst være så mange dage lang */
export const MAKS_DAGE = 120;
/** Så mange dage før eksamen starter en ny plan som udgangspunkt */
export const STANDARD_DAGE = 28;
export const MAKS_NAVN = 120;
export const MAKS_FORLOEB = 100;

export type Opgavetype = 'laes' | 'gentag' | 'overblik';

export interface Opgave {
  type: Opgavetype;
  /** Navnet på forløbet. Tomt ved overblik. */
  navn: string;
  /** Forløbets status, da planen blev lavet */
  status: Status | null;
}

export interface PlanDag {
  dato: string;
  opgaver: Opgave[];
  klaret: boolean;
}

export interface PlanForloeb {
  /** Forløbets id i pensumtjeklisten, så status kan hentes igen */
  id: string;
  navn: string;
  status: Status | null;
}

export interface Plan {
  id: string;
  /** Eksamenens navn, fx "Matematik A, skriftlig" */
  navn: string;
  /** Eksamensdagen */
  eksamen: string;
  /** Fagets navn og id i pensumtjeklisten */
  fag: string;
  fagId: string | null;
  forloeb: PlanForloeb[];
  dage: PlanDag[];
}

export interface LaeseplanData {
  planer: Plan[];
}

const RANG: Record<Status, number> = { roed: 0, gul: 1, groen: 2 };

/** Rød først, så gul og grøn. Forløb med samme status beholder rækkefølgen. */
export function sorter<T extends { status: Status | null }>(forloeb: readonly T[]): T[] {
  return forloeb
    .map((f, nr) => ({ f, nr }))
    .sort((a, b) => RANG[a.f.status ?? 'roed'] - RANG[b.f.status ?? 'roed'] || a.nr - b.nr)
    .map(({ f }) => f);
}

/** Den dag, en ny plan starter, hvis eleven ikke vælger en anden */
export function standardStart(idag: string, eksamen: string): string {
  const dage = dageTil(eksamen, idag);
  if (dage === null || dage <= STANDARD_DAGE) return idag;
  return plusDage(eksamen, -STANDARD_DAGE);
}

/** En fejl, der forklarer, hvorfor planen ikke kan laves, eller null */
export function planFejl(start: string, eksamen: string, idag: string, antalForloeb: number): string | null {
  if (!erDato(eksamen)) return 'Vælg en eksamen eller en dato.';
  const tilEksamen = dageTil(eksamen, idag) ?? 0;
  if (tilEksamen < 0) return 'Eksamen er overstået. Vælg en anden eksamen.';
  if (tilEksamen === 0) return 'Eksamen er i dag, så der er ingen dage at fordele læsningen på.';
  if (!erDato(start)) return 'Vælg den dag, planen skal starte.';
  if ((dageTil(start, idag) ?? 0) < 0) return 'Planen kan ikke starte før i dag.';
  const dage = dageTil(eksamen, start) ?? 0;
  if (dage <= 0) return 'Planen skal starte før eksamensdagen.';
  if (dage > MAKS_DAGE) return `Planen kan højst være ${MAKS_DAGE} dage lang. Vælg en senere startdag.`;
  if (antalForloeb === 0) return 'Vælg mindst ét forløb.';
  return null;
}

/**
 * Fordeler forløbene over dagene fra start til dagen før eksamen. Giver én
 * PlanDag for hver dag, også dage uden opgaver.
 */
export function fordel(forloeb: readonly { navn: string; status: Status | null }[], start: string, eksamen: string): PlanDag[] {
  const antalDage = dageTil(eksamen, start) ?? 0;
  if (antalDage <= 0 || forloeb.length === 0) return [];
  const sorteret = sorter(forloeb);
  const opgaver: Opgave[] = sorteret.map((f) => ({ type: 'laes', navn: f.navn, status: f.status }));
  // Dagen før eksamen er sat af til overblik, hvis der er mindst én dag i overskud
  const overblik = antalDage >= opgaver.length + 2;
  const dageTilOpgaver = overblik ? antalDage - 1 : antalDage;
  if (overblik) {
    const svaere = sorteret.filter((f) => f.status !== 'groen');
    const plads = dageTilOpgaver - opgaver.length;
    for (const f of svaere.slice(0, plads)) opgaver.push({ type: 'gentag', navn: f.navn, status: f.status });
  }
  const dage: PlanDag[] = Array.from({ length: antalDage }, (_, i) => ({ dato: plusDage(start, i), opgaver: [], klaret: false }));
  // Opgave nr. k kommer på dag floor(k · dage / opgaver). Så bliver de spredt
  // jævnt ud, og der kommer flere på samme dag, hvis der er flere opgaver end dage.
  opgaver.forEach((opgave, k) => {
    dage[Math.floor((k * dageTilOpgaver) / opgaver.length)].opgaver.push(opgave);
  });
  if (overblik) dage[antalDage - 1].opgaver.push({ type: 'overblik', navn: '', status: null });
  return dage;
}

/**
 * Laver planen igen fra startdagen med de nye forløb. Klarede dage før start
 * bliver stående. Dage før start, der ikke er klaret, forsvinder, for deres
 * forløb er med i den nye plan.
 */
export function lavIgen(plan: Plan, forloeb: PlanForloeb[], start: string): Plan {
  const foer = plan.dage.filter((d) => d.dato < start && d.klaret);
  return { ...plan, forloeb, dage: [...foer, ...fordel(forloeb, start, plan.eksamen)] };
}

export interface Fremgang {
  /** Dage med opgaver */
  dage: number;
  klaret: number;
  /** Dage med opgaver før i dag, som ikke er klaret */
  bagud: number;
}

export function fremgang(plan: Plan, idag: string): Fremgang {
  const medOpgaver = plan.dage.filter((d) => d.opgaver.length > 0);
  return {
    dage: medOpgaver.length,
    klaret: medOpgaver.filter((d) => d.klaret).length,
    bagud: medOpgaver.filter((d) => !d.klaret && d.dato < idag).length,
  };
}

/** Dagen i dag, hvis den har opgaver, ellers den næste dag med opgaver */
export function naesteDag(plan: Plan, idag: string): PlanDag | null {
  return plan.dage.find((d) => d.dato >= idag && d.opgaver.length > 0) ?? null;
}

export function nytId(brugte: ReadonlySet<string>, tilfaeldig: () => number = Math.random): string {
  for (;;) {
    const id = tilfaeldig().toString(36).slice(2, 10).padEnd(8, '0');
    if (!brugte.has(id)) return id;
  }
}

function tekst(vaerdi: unknown, maks: number): string {
  return typeof vaerdi === 'string' ? vaerdi.trim().replace(/\s+/g, ' ').slice(0, maks) : '';
}

function status(vaerdi: unknown): Status | null {
  return vaerdi === 'roed' || vaerdi === 'gul' || vaerdi === 'groen' ? vaerdi : null;
}

const TYPER: readonly Opgavetype[] = ['laes', 'gentag', 'overblik'];

/** Læser gemte data. Det, der ikke giver mening, springes over. */
export function laesLaeseplan(raa: unknown): LaeseplanData {
  const liste = (raa as Partial<LaeseplanData> | null)?.planer;
  if (!Array.isArray(liste)) return { planer: [] };
  const planer: Plan[] = [];
  const brugte = new Set<string>();
  for (const p of liste) {
    if (!p || typeof p !== 'object' || typeof p.eksamen !== 'string' || !erDato(p.eksamen)) continue;
    let id = typeof p.id === 'string' && /^[a-z0-9]{1,16}$/.test(p.id) ? p.id : '';
    if (!id || brugte.has(id)) id = nytId(brugte);
    brugte.add(id);
    const forloeb: PlanForloeb[] = (Array.isArray(p.forloeb) ? p.forloeb : [])
      .filter((f: unknown) => f && typeof f === 'object')
      .slice(0, MAKS_FORLOEB)
      .map((f: PlanForloeb) => ({ id: typeof f.id === 'string' ? f.id : '', navn: tekst(f.navn, MAKS_NAVN), status: status(f.status) }));
    const set = new Set<string>();
    const dage: PlanDag[] = [];
    for (const d of Array.isArray(p.dage) ? p.dage : []) {
      if (!d || typeof d.dato !== 'string' || !erDato(d.dato) || set.has(d.dato)) continue;
      set.add(d.dato);
      const opgaver: Opgave[] = (Array.isArray(d.opgaver) ? d.opgaver : [])
        .filter((o: Opgave) => o && TYPER.includes(o.type))
        .map((o: Opgave) => ({ type: o.type, navn: tekst(o.navn, MAKS_NAVN), status: status(o.status) }));
      dage.push({ dato: d.dato, opgaver, klaret: d.klaret === true });
      if (dage.length === MAKS_DAGE * 2) break;
    }
    dage.sort((a, b) => (a.dato < b.dato ? -1 : a.dato > b.dato ? 1 : 0));
    planer.push({
      id,
      navn: tekst(p.navn, MAKS_NAVN),
      eksamen: p.eksamen,
      fag: tekst(p.fag, MAKS_NAVN),
      fagId: typeof p.fagId === 'string' ? p.fagId : null,
      forloeb,
      dage,
    });
    if (planer.length === MAKS_PLANER) break;
  }
  return { planer };
}
