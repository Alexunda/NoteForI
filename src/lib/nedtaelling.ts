// Logikken bag nedtællingen (/vaerktoejer/nedtaelling/) og boksen med den
// næste eksamen på forsiden. Eleven skriver selv sine eksamener ind. Data
// gemmes under gh:v1:nedtaelling i formatet Nedtaelling (src/lib/lager.ts).
//
// Datoer er kalenderdatoer (ÅÅÅÅ-MM-DD) uden klokkeslæt. De regnes om til et
// dagsnummer i UTC, så sommertid ikke kan give en dag for meget eller for lidt.
//
// Funktionerne er rene, så de kan testes med `npm test`.

import { dageTil, datoForDag, datoTekst, dagsnummer, erDato } from './dato.ts';
import type { Nedtaelling } from './lager.ts';

export { dageTil, datoForDag, datoTekst, dagsnummer, erDato };

export type Eksamen = Nedtaelling['eksamener'][number];

/** Så mange tegn må navnet på en eksamen højst have */
export const MAKS_NAVN = 80;

/** Så mange eksamener kan gemmes. Det er langt flere, end nogen har brug for */
export const MAKS_EKSAMENER = 50;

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

