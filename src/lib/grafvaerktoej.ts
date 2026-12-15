// Grafværktøjets gemte data: forskrifterne og teksten med data til
// regression. De gemmes i localStorage under gh:v1:graf (src/lib/lager.ts).
// Dataene kan være rettet eller gamle, så de tjekkes, før de bruges.

import type { Modeltype } from './regression.ts';

export const MODELTYPER: Modeltype[] = ['lineaer', 'eksponentiel', 'potens', 'andengrad', 'sinus'];

/** Så mange forskrifter kan man tegne på én gang. Der er fire kurvefarver */
export const MAKS_FORSKRIFTER = 4;

/** Navnene på forskrifterne i rækkefølge */
export const NAVNE = ['f', 'g', 'h', 'k'] as const;

/** Så lang må teksten med data højst være, så localStorage ikke fyldes op */
export const MAKS_DATA = 20_000;

export interface GrafvaerktoejData {
  forskrifter: string[];
  /** Teksten med data til regression, som den blev skrevet eller sat ind */
  data: string;
  /** Den valgte regressionsmodel */
  model: Modeltype;
}

export const START: GrafvaerktoejData = { forskrifter: ['x^2 − 2'], data: '', model: 'lineaer' };

/** Læser gemte data. Ugyldige dele springes over, og resten bruges. */
export function laesGrafvaerktoej(raa: unknown): GrafvaerktoejData {
  if (typeof raa !== 'object' || raa === null) return { ...START, forskrifter: [...START.forskrifter] };
  const data = raa as Record<string, unknown>;
  const forskrifter = Array.isArray(data.forskrifter)
    ? data.forskrifter.filter((f): f is string => typeof f === 'string').slice(0, MAKS_FORSKRIFTER)
    : [];
  return {
    forskrifter: forskrifter.length > 0 ? forskrifter : [...START.forskrifter],
    data: typeof data.data === 'string' ? data.data.slice(0, MAKS_DATA) : '',
    model: MODELTYPER.includes(data.model as Modeltype) ? (data.model as Modeltype) : START.model,
  };
}
