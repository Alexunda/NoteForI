// Lommeregnerens data: den valgte vinkelenhed og historikken. De gemmes i
// localStorage under gh:v1:lommeregner (src/lib/lager.ts). Dataene kan være
// rettet eller gamle, så de tjekkes, før de bruges.

import type { Vinkelenhed } from './graf/udtryk.ts';

/** Så mange regnestykker gemmes. De ældste forsvinder først. */
export const MAKS_HISTORIK = 50;

export interface Regnestykke {
  /** Udtrykket, som det blev skrevet */
  udtryk: string;
  /** Svaret som tekst, fx "0,5" eller "1,5 · 10^12" */
  svar: string;
  /** Vinkelenheden, hvis svaret afhænger af den, ellers null */
  vinkel: Vinkelenhed | null;
}

export interface LommeregnerData {
  vinkel: Vinkelenhed;
  /** Nyeste først */
  historik: Regnestykke[];
}

export const TOM: LommeregnerData = { vinkel: 'grader', historik: [] };

const erVinkel = (v: unknown): v is Vinkelenhed => v === 'grader' || v === 'radianer';

/** Læser gemte data. Ugyldige dele springes over, og resten bruges. */
export function laesLommeregner(raa: unknown): LommeregnerData {
  if (typeof raa !== 'object' || raa === null) return { ...TOM, historik: [] };
  const data = raa as Record<string, unknown>;
  const historik: Regnestykke[] = [];
  if (Array.isArray(data.historik)) {
    for (const post of data.historik) {
      if (typeof post !== 'object' || post === null) continue;
      const { udtryk, svar, vinkel } = post as Record<string, unknown>;
      if (typeof udtryk !== 'string' || typeof svar !== 'string' || udtryk.trim() === '') continue;
      historik.push({ udtryk, svar, vinkel: erVinkel(vinkel) ? vinkel : null });
      if (historik.length === MAKS_HISTORIK) break;
    }
  }
  return { vinkel: erVinkel(data.vinkel) ? data.vinkel : TOM.vinkel, historik };
}

/**
 * Lægger et regnestykke øverst i historikken. Er det det samme som det
 * øverste, kommer det ikke med to gange.
 */
export function tilfoej(historik: readonly Regnestykke[], nyt: Regnestykke): Regnestykke[] {
  const [oeverst] = historik;
  if (oeverst && oeverst.udtryk === nyt.udtryk && oeverst.vinkel === nyt.vinkel && oeverst.svar === nyt.svar) {
    return [...historik];
  }
  return [nyt, ...historik].slice(0, MAKS_HISTORIK);
}

/**
 * Sætter tekst ind i feltet, hvor markøren står, og giver den nye tekst og
 * markørens nye plads. Er noget markeret, erstattes det.
 */
export function saetInd(tekst: string, start: number, slut: number, indsaet: string): { tekst: string; markoer: number } {
  const a = Math.max(0, Math.min(start, tekst.length));
  const b = Math.max(a, Math.min(slut, tekst.length));
  return { tekst: tekst.slice(0, a) + indsaet + tekst.slice(b), markoer: a + indsaet.length };
}

/** Sletter tegnet før markøren eller det markerede. */
export function sletFoer(tekst: string, start: number, slut: number): { tekst: string; markoer: number } {
  const a = Math.max(0, Math.min(start, tekst.length));
  const b = Math.max(a, Math.min(slut, tekst.length));
  if (a !== b) return { tekst: tekst.slice(0, a) + tekst.slice(b), markoer: a };
  if (a === 0) return { tekst, markoer: 0 };
  return { tekst: tekst.slice(0, a - 1) + tekst.slice(a), markoer: a - 1 };
}
