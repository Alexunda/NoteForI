// Logikken bag timeren (/vaerktoejer/timer/). Man læser i en blok (25
// minutter som standard) og holder så pause (5 minutter som standard).
//
// Når en læseblok slutter, starter pausen af sig selv. Når pausen slutter,
// står timeren stille, til man starter den næste blok.
//
// Tiden regnes ud fra sluttidspunktet og ikke ved at tælle sekunder. Så
// passer den, selv om fanen ligger i baggrunden, og browseren kører timere
// sjældnere, og selv om siden genindlæses. Data gemmes under gh:v1:timer.
//
// Funktionerne er rene, så de kan testes med `npm test`. Tid er
// millisekunder (som Date.now()).

export type Fase = 'laes' | 'pause';

export interface Indstillinger {
  /** Minutter i en læseblok */
  laes: number;
  /** Minutter i en pause */
  pause: number;
  /** Om der kommer en lyd, når en blok eller en pause slutter */
  lyd: boolean;
}

export interface Tilstand {
  fase: Fase;
  /** Sluttidspunktet for fasen, når timeren kører, ellers null */
  slut: number | null;
  /** Tid tilbage af fasen, når timeren står stille */
  tilbage: number;
  /** Læseblokke, der er gjort færdige i dag */
  blokke: number;
  /** Den dag (ÅÅÅÅ-MM-DD), blokkene er talt for */
  dag: string;
}

export interface TimerData {
  indstillinger: Indstillinger;
  tilstand: Tilstand;
}

export const STANDARD: Indstillinger = { laes: 25, pause: 5, lyd: true };

export const GRAENSER = {
  laes: { min: 1, maks: 120 },
  pause: { min: 1, maks: 60 },
} as const;

const MINUT = 60_000;

/** Længden af en fase i millisekunder */
export function varighed(fase: Fase, indstillinger: Indstillinger): number {
  return (fase === 'laes' ? indstillinger.laes : indstillinger.pause) * MINUT;
}

/** Et helt antal minutter inden for grænserne. Ugyldige værdier giver standarden. */
export function rensMinutter(vaerdi: unknown, hvad: 'laes' | 'pause'): number {
  const tal = typeof vaerdi === 'number' ? vaerdi : typeof vaerdi === 'string' ? Number(vaerdi.replace(',', '.')) : NaN;
  if (!Number.isFinite(tal)) return STANDARD[hvad];
  const { min, maks } = GRAENSER[hvad];
  return Math.min(maks, Math.max(min, Math.round(tal)));
}

export function nyTilstand(indstillinger: Indstillinger, dag: string): Tilstand {
  return { fase: 'laes', slut: null, tilbage: varighed('laes', indstillinger), blokke: 0, dag };
}

/** Læser gemte data. Rodede eller manglende data giver standardværdierne. */
export function laesTimer(data: unknown, dag: string): TimerData {
  const raa = (data ?? {}) as { indstillinger?: Partial<Indstillinger>; tilstand?: Partial<Tilstand> };
  const ind = raa.indstillinger ?? {};
  const indstillinger: Indstillinger = {
    laes: rensMinutter(ind.laes, 'laes'),
    pause: rensMinutter(ind.pause, 'pause'),
    lyd: typeof ind.lyd === 'boolean' ? ind.lyd : STANDARD.lyd,
  };
  const t = raa.tilstand;
  if (!t || (t.fase !== 'laes' && t.fase !== 'pause')) return { indstillinger, tilstand: nyTilstand(indstillinger, dag) };
  const fuld = varighed(t.fase, indstillinger);
  const slut = typeof t.slut === 'number' && Number.isFinite(t.slut) ? t.slut : null;
  const tilbage =
    typeof t.tilbage === 'number' && Number.isFinite(t.tilbage) ? Math.min(fuld, Math.max(0, t.tilbage)) : fuld;
  const blokke = typeof t.blokke === 'number' && Number.isInteger(t.blokke) && t.blokke >= 0 ? t.blokke : 0;
  const tilstand: Tilstand = {
    fase: t.fase,
    slut,
    tilbage,
    blokke: t.dag === dag ? blokke : 0,
    dag,
  };
  return { indstillinger, tilstand };
}

export function koerer(tilstand: Tilstand): boolean {
  return tilstand.slut !== null;
}

/** Tid tilbage af den aktuelle fase */
export function tidTilbage(tilstand: Tilstand, nu: number): number {
  return tilstand.slut === null ? tilstand.tilbage : Math.max(0, tilstand.slut - nu);
}

export function start(tilstand: Tilstand, nu: number): Tilstand {
  if (koerer(tilstand)) return tilstand;
  return { ...tilstand, slut: nu + tilstand.tilbage };
}

export function stop(tilstand: Tilstand, nu: number): Tilstand {
  if (!koerer(tilstand)) return tilstand;
  return { ...tilstand, slut: null, tilbage: tidTilbage(tilstand, nu) };
}

/** Starter den aktuelle fase forfra og stopper timeren */
export function nulstil(tilstand: Tilstand, indstillinger: Indstillinger): Tilstand {
  return { ...tilstand, slut: null, tilbage: varighed(tilstand.fase, indstillinger) };
}

/**
 * Springer resten af fasen over. Fra en læseblok går man til pausen, og den
 * kører videre, hvis timeren kørte. Fra en pause går man til en ny læseblok,
 * som står stille. En blok, man springer over, tæller ikke med.
 */
export function spring(tilstand: Tilstand, indstillinger: Indstillinger, nu: number): Tilstand {
  if (tilstand.fase === 'laes') {
    const pause = varighed('pause', indstillinger);
    return { ...tilstand, fase: 'pause', slut: koerer(tilstand) ? nu + pause : null, tilbage: pause };
  }
  return { ...tilstand, fase: 'laes', slut: null, tilbage: varighed('laes', indstillinger) };
}

export type Haendelse = 'blok-slut' | 'pause-slut';

/**
 * Regner tilstanden frem til tidspunktet nu. Er læseblokken slut, starter
 * pausen fra det tidspunkt, blokken sluttede. Er pausen også slut, står
 * timeren klar med en ny læseblok. Det virker også, hvis man har været væk
 * i flere timer. `haendelser` siger, hvad der er sket, så siden kan vise en
 * besked.
 */
export function fremad(
  tilstand: Tilstand,
  indstillinger: Indstillinger,
  nu: number,
  dag: string,
): { tilstand: Tilstand; haendelser: Haendelse[] } {
  let t = tilstand.dag === dag ? tilstand : { ...tilstand, blokke: 0, dag };
  const haendelser: Haendelse[] = [];
  if (t.slut !== null && t.fase === 'laes' && nu >= t.slut) {
    const pause = varighed('pause', indstillinger);
    t = { ...t, fase: 'pause', slut: t.slut + pause, tilbage: pause, blokke: t.blokke + 1 };
    haendelser.push('blok-slut');
  }
  if (t.slut !== null && t.fase === 'pause' && nu >= t.slut) {
    t = { ...t, fase: 'laes', slut: null, tilbage: varighed('laes', indstillinger) };
    haendelser.push('pause-slut');
  }
  return { tilstand: t, haendelser };
}

/**
 * Hvornår der skal komme en lyd, regnet i millisekunder fra nu: når
 * læseblokken slutter, og når pausen bagefter slutter. Tom, når timeren
 * står stille.
 */
export function lydTider(tilstand: Tilstand, indstillinger: Indstillinger, nu: number): number[] {
  if (tilstand.slut === null) return [];
  const foerste = Math.max(0, tilstand.slut - nu);
  return tilstand.fase === 'laes' ? [foerste, foerste + varighed('pause', indstillinger)] : [foerste];
}

/**
 * Nye indstillinger. Står timeren stille ved starten af en fase, får fasen
 * den nye længde med det samme. Ellers gælder de nye længder fra næste fase.
 */
export function nyeIndstillinger(data: TimerData, ny: Indstillinger): TimerData {
  const { tilstand, indstillinger } = data;
  const urort = !koerer(tilstand) && tilstand.tilbage === varighed(tilstand.fase, indstillinger);
  return {
    indstillinger: ny,
    tilstand: urort ? { ...tilstand, tilbage: varighed(tilstand.fase, ny) } : tilstand,
  };
}

/** Fx "24:59". Over en time: "1:05:00". Rundes op, så der står 0:00 præcis, når tiden er gået. */
export function visTid(ms: number): string {
  const sekunder = Math.max(0, Math.ceil(ms / 1000));
  const timer = Math.floor(sekunder / 3600);
  const minutter = Math.floor((sekunder % 3600) / 60);
  const sek = String(sekunder % 60).padStart(2, '0');
  return timer > 0 ? `${timer}:${String(minutter).padStart(2, '0')}:${sek}` : `${minutter}:${sek}`;
}
