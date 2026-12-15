// Søgningen (Pagefind). Indekset bygges efter `astro build` af
// scripts/byg-soegning.mjs, og søgesiden er src/pages/soeg.astro.
//
// Hvilke sider der kommer med i søgningen, afgøres her ud fra stien. Sider,
// der kun er lister over andre sider (forsiden, /fag/, /vaerktoejer/ og
// /studieteknik/),
// kommer ikke med, for så ville de stå øverst i næsten alle søgninger.
// scripts/byg-soegning.mjs stopper buildet, hvis en ny side hverken er søgbar
// eller står på listen over sider, der ikke skal med.

/** Typerne i søgningen. `vaerdi` er filterets værdi, `navn` står i menuen. */
export const SOEGETYPER = [
  { vaerdi: 'Emne', navn: 'Emner' },
  { vaerdi: 'Fag', navn: 'Fagoversigter' },
  { vaerdi: 'Eksamen', navn: 'Eksamen' },
  { vaerdi: 'Værktøj', navn: 'Værktøjer' },
  { vaerdi: 'Studieteknik', navn: 'Studieteknik' },
  { vaerdi: 'Om siden', navn: 'Om siden' },
] as const;

export type Soegetype = (typeof SOEGETYPER)[number]['vaerdi'];

/**
 * Filtrene i søgningen. Navnene er dem, Pagefind og URL'en bruger. Der er
 * ikke et filter for klassetrin, fordi næsten alle emner har klassetrin
 * 'ukendt' endnu. Et filter ville skjule dem. Klassetrinnet står i stedet i
 * linjen under titlen, når det er kendt.
 */
export const FILTRE = ['type', 'fag', 'niveau'] as const;

export type Filternavn = (typeof FILTRE)[number];

export type Filtre = Partial<Record<Filternavn, string>>;

/**
 * Sidens type i søgningen ud fra stien uden base, fx '/fag/kemi/'. Giver
 * null for sider, der ikke skal i søgningen.
 */
export function soegetype(sti: string): Soegetype | null {
  const dele = sti.split('/').filter(Boolean);
  const [omraade] = dele;
  if (omraade === 'fag') {
    if (dele.length === 2) return 'Fag';
    if (dele.length === 3) return 'Emne';
    return null;
  }
  if (omraade === 'eksamen') return 'Eksamen';
  if (omraade === 'vaerktoejer') return dele.length === 2 ? 'Værktøj' : null;
  if (omraade === 'studieteknik') return dele.length === 2 ? 'Studieteknik' : null;
  if (omraade === 'kilder' || omraade === 'om') return dele.length === 1 ? 'Om siden' : null;
  return null;
}

/** Det, en side kan fortælle søgningen ud over typen. */
export interface Soegedata {
  /** Fagene med niveauer, fx [{ navn: 'Kemi', niveau: ['B', 'A'] }] */
  fag?: readonly { navn: string; niveau: readonly string[] }[];
  /** Klassetrinnene, som de skrives på siden, fx ['1.g', '2.g']. Kun til linjen under titlen. */
  klassetrin?: readonly string[];
}

/** Filtrene til Pagefind (data-pagefind-filter). Hver værdi kommer én gang. */
export function soegefiltre(type: Soegetype, data: Soegedata = {}): [Filternavn, string][] {
  const filtre: [Filternavn, string][] = [['type', type]];
  const tilfoej = (navn: Filternavn, vaerdi: string) => {
    if (!filtre.some(([n, v]) => n === navn && v === vaerdi)) filtre.push([navn, vaerdi]);
  };
  for (const fag of data.fag ?? []) tilfoej('fag', fag.navn);
  for (const fag of data.fag ?? []) for (const niveau of fag.niveau) tilfoej('niveau', niveau);
  return filtre;
}

/** Linjen under titlen i resultatet, fx "Emne · Matematik A · 1.g og 2.g". */
export function soegeinfo(type: Soegetype, data: Soegedata = {}): string {
  const dele: string[] = [type];
  for (const fag of data.fag ?? []) {
    dele.push(fag.niveau.length > 0 ? `${fag.navn} ${fag.niveau.join(', ')}` : fag.navn);
  }
  if (data.klassetrin && data.klassetrin.length > 0) dele.push(listeTekst(data.klassetrin));
  return dele.join(' · ');
}

/** ['1.g', '2.g', '3.g'] giver "1.g, 2.g og 3.g". */
function listeTekst(ord: readonly string[]): string {
  if (ord.length <= 1) return ord.join('');
  return `${ord.slice(0, -1).join(', ')} og ${ord[ord.length - 1]}`;
}

/** En del af et uddrag. Markerede dele er dem, der passer på søgningen. */
export interface UddragDel {
  tekst: string;
  markeret: boolean;
}

const ENTITETER: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function afkod(tekst: string): string {
  return tekst.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (hele, kode: string) => {
    if (kode[0] === '#') {
      const tal = kode[1] === 'x' || kode[1] === 'X' ? parseInt(kode.slice(2), 16) : parseInt(kode.slice(1), 10);
      return Number.isFinite(tal) && tal > 0 && tal <= 0x10ffff ? String.fromCodePoint(tal) : hele;
    }
    return ENTITETER[kode.toLowerCase()] ?? hele;
  });
}

/**
 * Deler Pagefinds uddrag op i tekst og markeringer. Uddraget er HTML, hvor
 * teksten er escapet, og ordene fra søgningen står i <mark>. Delene vises som
 * tekst, så uddraget aldrig sættes ind som HTML. Andre tags fjernes.
 */
export function delUddrag(uddrag: string): UddragDel[] {
  const dele: UddragDel[] = [];
  let markeret = false;
  for (const stykke of uddrag.split(/(<\/?mark(?:\s[^>]*)?>)/i)) {
    if (/^<mark[\s>]/i.test(stykke)) {
      markeret = true;
      continue;
    }
    if (/^<\/mark>$/i.test(stykke)) {
      markeret = false;
      continue;
    }
    const tekst = afkod(stykke.replace(/<[^>]*>/g, ''));
    if (tekst === '') continue;
    const forrige = dele[dele.length - 1];
    if (forrige && forrige.markeret === markeret) forrige.tekst += tekst;
    else dele.push({ tekst, markeret });
  }
  return dele;
}

/** "Ingen resultater", "1 resultat", "12 resultater". */
export function antalTekst(antal: number): string {
  if (antal === 0) return 'Ingen resultater';
  return antal === 1 ? '1 resultat' : `${antal} resultater`;
}

/** Søgeordet og filtrene fra URL'ens query string, fx "?q=vektor&fag=Matematik". */
export function laesSoegning(query: string): { q: string; filtre: Filtre } {
  const parametre = new URLSearchParams(query);
  const filtre: Filtre = {};
  for (const navn of FILTRE) {
    const vaerdi = parametre.get(navn)?.trim();
    if (vaerdi) filtre[navn] = vaerdi;
  }
  return { q: parametre.get('q') ?? '', filtre };
}

/** Det modsatte af laesSoegning. Tomme felter kommer ikke med. */
export function soegningTilQuery(q: string, filtre: Filtre): string {
  const parametre = new URLSearchParams();
  if (q.trim()) parametre.set('q', q);
  for (const navn of FILTRE) {
    const vaerdi = filtre[navn];
    if (vaerdi) parametre.set(navn, vaerdi);
  }
  const tekst = parametre.toString();
  return tekst ? `?${tekst}` : '';
}

/** Filtrene i den form, Pagefind vil have dem. Tomme filtre kommer ikke med. */
export function pagefindFiltre(filtre: Filtre): Record<string, string> {
  const resultat: Record<string, string> = {};
  for (const navn of FILTRE) {
    const vaerdi = filtre[navn];
    if (vaerdi) resultat[navn] = vaerdi;
  }
  return resultat;
}
