// Logikken bag flashcards (/vaerktoejer/flashcards/) med Leitner-systemet:
//
// - Hvert kort ligger i en af fem bokse. Et nyt kort starter i boks 1.
// - Kan man kortet, flytter det én boks op. Kan man det ikke, ryger det
//   tilbage i boks 1.
// - Jo højere boks, jo længere går der, før kortet kommer igen: 1, 2, 4, 8
//   og 16 dage. Det er værktøjets eget valg og ikke en regel fra en kilde.
//
// Kortene kommer enten fra begreberne på emnesiderne (/data/begreber/<fag>.json)
// eller fra elevens egne dæk. Data gemmes under gh:v1:flashcards.
//
// Funktionerne er rene, så de kan testes med `npm test`.

import { dageTil, erDato, plusDage } from './dato.ts';

export const BOKSE = [1, 2, 3, 4, 5] as const;
export type Boks = (typeof BOKSE)[number];

/** Dage, før et kort i boksen kommer igen */
export const INTERVAL: Record<Boks, number> = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 };

/** Så mange nye kort kommer der højst med i en runde */
export const MAKS_NYE = 10;
/** Så mange kort, der er klar, kommer der højst med i en runde */
export const MAKS_KLAR = 50;

export const MAKS_DAEK = 30;
export const MAKS_KORT = 300;
export const MAKS_TEKST = 500;
export const MAKS_DAEKNAVN = 60;

export interface KortStatus {
  boks: Boks;
  /** Den dag, kortet er klar igen */
  naeste: string;
}

export interface EgetKort {
  id: string;
  forside: string;
  bagside: string;
}

export interface EgetDaek {
  id: string;
  navn: string;
  kort: EgetKort[];
}

export interface FlashcardData {
  egne: EgetDaek[];
  /** Status for hvert kort, man har svaret på. Nøglen er kortets id. */
  status: Record<string, KortStatus>;
}

/** Id for et kort i et eget dæk, fx "egen/k3j9x2ab/p0q1r2s3" */
export function egetKortId(daek: string, kort: string): string {
  return `egen/${daek}/${kort}`;
}

/** Starten på id'erne for et dæk eller et emne, fx "matematik/" eller "egen/k3j9x2ab/" */
export function daekPraefiks(daek: { type: 'fag'; fag: string; emne?: string | null } | { type: 'egen'; id: string }): string {
  if (daek.type === 'egen') return `egen/${daek.id}/`;
  return daek.emne ? `${daek.emne}#` : `${daek.fag}/`;
}

function erBoks(vaerdi: unknown): vaerdi is Boks {
  return typeof vaerdi === 'number' && (BOKSE as readonly number[]).includes(vaerdi);
}

function tekst(vaerdi: unknown, maks: number): string {
  return typeof vaerdi === 'string' ? vaerdi.trim().slice(0, maks) : '';
}

export function nytId(brugte: ReadonlySet<string>, tilfaeldig: () => number = Math.random): string {
  for (;;) {
    const id = tilfaeldig().toString(36).slice(2, 10).padEnd(8, '0');
    if (!brugte.has(id)) return id;
  }
}

/** Læser gemte data. Det, der ikke giver mening, springes over. */
export function laesFlashcards(raa: unknown): FlashcardData {
  const data = (raa ?? {}) as Partial<FlashcardData>;
  const egne: EgetDaek[] = [];
  const daekId = new Set<string>();
  for (const d of Array.isArray(data.egne) ? data.egne : []) {
    if (!d || typeof d !== 'object') continue;
    let id = typeof d.id === 'string' && /^[a-z0-9]{1,16}$/.test(d.id) ? d.id : '';
    if (!id || daekId.has(id)) id = nytId(daekId);
    daekId.add(id);
    const kortId = new Set<string>();
    const kort: EgetKort[] = [];
    for (const k of Array.isArray(d.kort) ? d.kort : []) {
      const forside = tekst(k?.forside, MAKS_TEKST);
      const bagside = tekst(k?.bagside, MAKS_TEKST);
      if (!forside && !bagside) continue;
      let kid = typeof k.id === 'string' && /^[a-z0-9]{1,16}$/.test(k.id) ? k.id : '';
      if (!kid || kortId.has(kid)) kid = nytId(kortId);
      kortId.add(kid);
      kort.push({ id: kid, forside, bagside });
      if (kort.length === MAKS_KORT) break;
    }
    egne.push({ id, navn: tekst(d.navn, MAKS_DAEKNAVN) || 'Mit dæk', kort });
    if (egne.length === MAKS_DAEK) break;
  }
  const status: Record<string, KortStatus> = {};
  const raaStatus = data.status;
  if (raaStatus && typeof raaStatus === 'object' && !Array.isArray(raaStatus)) {
    for (const [id, s] of Object.entries(raaStatus)) {
      if (erBoks(s?.boks) && typeof s.naeste === 'string' && erDato(s.naeste)) status[id] = { boks: s.boks, naeste: s.naeste };
    }
  }
  return { egne, status };
}

/** Den nye status efter et svar */
export function svar(foer: KortStatus | undefined, kunne: boolean, idag: string): KortStatus {
  if (!kunne) return { boks: 1, naeste: idag };
  const boks = Math.min(5, (foer?.boks ?? 1) + 1) as Boks;
  return { boks, naeste: plusDage(idag, INTERVAL[boks]) };
}

export function erKlar(status: KortStatus, idag: string): boolean {
  return (dageTil(status.naeste, idag) ?? 0) <= 0;
}

export interface Optaelling {
  ialt: number;
  /** Kort, man ikke har svaret på endnu */
  nye: number;
  /** Kort, man har set før, og som er klar i dag */
  klar: number;
  /** Antal kort i hver boks (indeks 0 er boks 1). Nye kort tæller ikke med. */
  bokse: number[];
  /** Den første dag, hvor et kort er klar igen, hvis intet er klar i dag */
  naeste: string | null;
}

/**
 * Tæller kortene i et dæk. Kender man ikke kortenes id'er (de indbyggede dæk
 * på oversigten), tælles ud fra præfikset og det samlede antal.
 */
export function optael(
  kort: { ider: readonly string[] } | { praefiks: string; ialt: number },
  status: Record<string, KortStatus>,
  idag: string,
): Optaelling {
  const set: KortStatus[] = [];
  let ialt: number;
  if ('ider' in kort) {
    ialt = kort.ider.length;
    for (const id of kort.ider) if (status[id]) set.push(status[id]);
  } else {
    ialt = kort.ialt;
    for (const [id, s] of Object.entries(status)) if (id.startsWith(kort.praefiks)) set.push(s);
  }
  const bokse = [0, 0, 0, 0, 0];
  let klar = 0;
  let naeste: string | null = null;
  for (const s of set) {
    bokse[s.boks - 1] += 1;
    if (erKlar(s, idag)) klar += 1;
    else if (naeste === null || s.naeste < naeste) naeste = s.naeste;
  }
  const nye = Math.max(0, ialt - set.length);
  return { ialt, nye, klar, bokse, naeste: klar > 0 || nye > 0 ? null : naeste };
}

/**
 * Kortene i en runde: først dem, der er klar, med de laveste bokse først,
 * og så op til MAKS_NYE nye kort i dækkets rækkefølge.
 */
export function lavRunde(
  ider: readonly string[],
  status: Record<string, KortStatus>,
  idag: string,
  maksNye = MAKS_NYE,
  maksKlar = MAKS_KLAR,
): string[] {
  const klar = ider
    .map((id, nr) => ({ id, nr, s: status[id] }))
    .filter((k) => k.s && erKlar(k.s, idag))
    .sort((a, b) => a.s.boks - b.s.boks || a.s.naeste.localeCompare(b.s.naeste) || a.nr - b.nr)
    .slice(0, maksKlar)
    .map((k) => k.id);
  const nye = ider.filter((id) => !status[id]).slice(0, maksNye);
  return [...klar, ...nye];
}

/** Fjerner status for alle kort, hvis id starter med præfikset */
export function nulstilStatus(status: Record<string, KortStatus>, praefiks: string): Record<string, KortStatus> {
  return Object.fromEntries(Object.entries(status).filter(([id]) => !id.startsWith(praefiks)));
}
