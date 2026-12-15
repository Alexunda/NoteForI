// Logikken bag nedtællingen (/vaerktoejer/nedtaelling/) og boksen med den
// næste eksamen på forsiden. Eleven skriver selv sine eksamener ind. Data
// gemmes under gh:v1:nedtaelling i formatet Nedtaelling (src/lib/lager.ts).
//
// Datoer er kalenderdatoer (ÅÅÅÅ-MM-DD) uden klokkeslæt. De regnes om til et
// dagsnummer i UTC, så sommertid ikke kan give en dag for meget eller for lidt.
//
// Funktionerne er rene, så de kan testes med `npm test`.

import type { Nedtaelling } from './lager.ts';

export type Eksamen = Nedtaelling['eksamener'][number];

/** Så mange tegn må navnet på en eksamen højst have */
export const MAKS_NAVN = 80;

/** Så mange eksamener kan gemmes. Det er langt flere, end nogen har brug for */
export const MAKS_EKSAMENER = 50;

const DATO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Dage siden 1. januar 1970 for en dato som "2027-05-20", eller null, hvis datoen ikke findes. */
export function dagsnummer(dato: string): number | null {
  const dele = DATO.exec(dato);
  if (!dele) return null;
  const [aar, maaned, dag] = dele.slice(1).map(Number);
  const tid = Date.UTC(aar, maaned - 1, dag);
  const tjek = new Date(tid);
  // Fanger datoer, der ikke findes, fx 2027-02-30
  if (tjek.getUTCFullYear() !== aar || tjek.getUTCMonth() !== maaned - 1 || tjek.getUTCDate() !== dag) return null;
  return Math.round(tid / 86_400_000);
}

export function erDato(dato: string): boolean {
  return dagsnummer(dato) !== null;
}

/** Dagens dato i brugerens egen tidszone som "ÅÅÅÅ-MM-DD" */
export function datoForDag(nu: Date): string {
  const maaned = String(nu.getMonth() + 1).padStart(2, '0');
  const dag = String(nu.getDate()).padStart(2, '0');
  return `${nu.getFullYear()}-${maaned}-${dag}`;
}

/** Antal dage fra idag til dato. Negativt, hvis datoen er overstået. */
export function dageTil(dato: string, idag: string): number | null {
  const til = dagsnummer(dato);
  const fra = dagsnummer(idag);
  if (til === null || fra === null) return null;
  return til - fra;
}

/**
 * Læser gemte data. Alt, der ikke er en eksamen med en gyldig dato, springes
 * over, så siden virker, selv om data er gamle eller rodede.
 */
export function laesEksamener(data: unknown): Eksamen[] {
  const liste = (data as Partial<Nedtaelling> | null)?.eksamener;
  if (!Array.isArray(liste)) return [];
  const eksamener: Eksamen[] = [];
  for (const punkt of liste) {
    const dato = typeof punkt?.dato === 'string' ? punkt.dato : '';
    if (!erDato(dato)) continue;
    const navn = typeof punkt?.navn === 'string' ? rensNavn(punkt.navn) : '';
    eksamener.push({ navn, dato });
    if (eksamener.length === MAKS_EKSAMENER) break;
  }
  return eksamener;
}

/** Fjerner mellemrum i enderne og gør et for langt navn kortere */
export function rensNavn(navn: string): string {
  return navn.trim().replace(/\s+/g, ' ').slice(0, MAKS_NAVN);
}

export interface Opdelt {
  /** Eksamener fra i dag og frem, den næste først */
  kommende: (Eksamen & { dage: number; nr: number })[];
  /** Overståede eksamener, den seneste først */
  overstaaede: (Eksamen & { dage: number; nr: number })[];
}

/**
 * Deler eksamenerne i kommende og overståede og sorterer dem. `nr` er
 * eksamenens plads i den gemte liste, så den kan rettes eller slettes.
 * Eksamener på samme dag beholder den rækkefølge, de blev skrevet ind i.
 */
export function opdel(eksamener: readonly Eksamen[], idag: string): Opdelt {
  const kommende: Opdelt['kommende'] = [];
  const overstaaede: Opdelt['overstaaede'] = [];
  eksamener.forEach((eksamen, nr) => {
    const dage = dageTil(eksamen.dato, idag);
    if (dage === null) return;
    (dage >= 0 ? kommende : overstaaede).push({ ...eksamen, dage, nr });
  });
  kommende.sort((a, b) => a.dage - b.dage || a.nr - b.nr);
  overstaaede.sort((a, b) => b.dage - a.dage || a.nr - b.nr);
  return { kommende, overstaaede };
}

/** Den næste eksamen fra i dag og frem, eller null */
export function naesteEksamen(eksamener: readonly Eksamen[], idag: string): (Eksamen & { dage: number }) | null {
  return opdel(eksamener, idag).kommende[0] ?? null;
}

/** "i dag", "i morgen", "om 12 dage", "i går" eller "for 3 dage siden" */
export function dageTekst(dage: number): string {
  if (dage === 0) return 'i dag';
  if (dage === 1) return 'i morgen';
  if (dage === -1) return 'i går';
  if (dage > 1) return `om ${dage} dage`;
  return `for ${-dage} dage siden`;
}

/** Fx "torsdag den 20. maj 2027". Den præcise form afhænger af browseren. */
export function datoTekst(dato: string, medAar = true): string {
  const dag = dagsnummer(dato);
  if (dag === null) return dato;
  return new Intl.DateTimeFormat('da-DK', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(medAar ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(dag * 86_400_000));
}
