// Logikken bag karaktergennemsnittet (/vaerktoejer/gennemsnit/). Resultatet
// er vejledende. Reglerne:
//
// - 7-trinsskalaen: 12, 10, 7, 4, 02, 00 og -3. Karakterbekendtgørelsen
//   (BEK nr. 262 af 20. marts 2007) § 1.
// - Vægte: A-niveau 2, B-niveau 1,5, C-niveau 1 og SRP 2. Har et fag mere end
//   én karakter, deles vægten ligeligt mellem karaktererne. På de treårige
//   uddannelser tæller hver afsluttende, intern prøve i grundforløbet med
//   vægten 0,25. Prøvebekendtgørelsen (BEK nr. 3 af 5. januar 2026) § 66,
//   stk. 1, 2 og 4.
//   Prøverne i stx er almen sprogforståelse og naturvidenskabeligt
//   grundforløb. Gymnasieloven (LBK nr. 624 af 18. juni 2026) § 21, stk. 3
//   og 5.
// - Det vægtede gennemsnit er summen af karaktererne gange deres vægt delt
//   med summen af vægtene. Karakterbekendtgørelsen § 20, stk. 2.
// - Foreløbigt eksamensresultat: det vægtede gennemsnit af karaktererne på
//   beviset, også årskaraktererne. Prøvebekendtgørelsen § 67, stk. 2.
// - For at bestå skal det foreløbige eksamensresultat være mindst 2,0, og det
//   kan ikke nås ved afrunding. Karakterbekendtgørelsen § 17, stk. 2, og
//   prøvebekendtgørelsen § 67, stk. 1. Der er flere krav (fx "Bestået" ved
//   prøver, der bedømmes bestået/ikke bestået), som værktøjet ikke tjekker.
// - Eksamensresultat: det foreløbige ganget med 1,03 ved fem fag på A-niveau
//   og med 1,06 ved seks eller flere. Prøvebekendtgørelsen § 68, stk. 1.
// - Kun karaktererne på beviset tæller. Er der flere prøver i samme fag og på
//   samme niveau, kommer som regel kun den højeste karakter med, og en
//   prøvekarakter på et lavere niveau kommer ikke med, hvis man senere tager
//   prøve på et højere niveau. Prøvebekendtgørelsen § 65, stk. 1 og 2. Er der
//   flere afsluttende standpunktskarakterer i samme fag og på samme niveau,
//   tæller den fra terminen med den seneste prøve. Prøvebekendtgørelsen § 58,
//   nr. 1. Værktøjet tjekker ikke det, så eleven skal selv kun skrive de
//   karakterer ind, der kommer på beviset.
//
// Karakterbekendtgørelsen § 18, stk. 2, siger, at gennemsnittet regnes med
// én decimal, men ikke, hvordan der rundes. Derfor viser værktøjet to
// decimaler, og resten skæres af. Så vises fx 1,996 som 1,99 og ikke som
// 2,00, for 2,0 kan ikke nås ved afrunding (§ 17, stk. 2).
//
// Funktionerne er rene, så de kan testes med `npm test`.

export const KARAKTERER = [12, 10, 7, 4, 2, 0, -3] as const;
export type Karakter = (typeof KARAKTERER)[number];

/** A-, B- og C-niveau, studieretningsprojektet og en prøve i grundforløbet */
export type Slags = 'A' | 'B' | 'C' | 'SRP' | 'GF';
export const SLAGS: readonly Slags[] = ['A', 'B', 'C', 'SRP', 'GF'];

export const VAEGT: Record<Slags, number> = { A: 2, B: 1.5, C: 1, SRP: 2, GF: 0.25 };

export const SLAGS_NAVN: Record<Slags, string> = {
  A: 'A-niveau',
  B: 'B-niveau',
  C: 'C-niveau',
  SRP: 'SRP',
  GF: 'Prøve i grundforløbet',
};

/** Så mange karakterer kan et fag have i værktøjet */
export const MAKS_KARAKTERER = 4;
export const MAKS_FAG = 30;
export const MAKS_NAVN = 60;

export interface Fag {
  id: string;
  navn: string;
  slags: Slags;
  /** null er en karakter, man ikke har valgt endnu */
  karakterer: (Karakter | null)[];
}

export interface GennemsnitData {
  fag: Fag[];
}

/**
 * SRP og prøverne i grundforløbet har kun én karakter. SRP: læreplanen for
 * studieretningsprojektet, pkt. 4.4 (se src/content/eksamen/srp.md). Prøverne
 * i grundforløbet: prøvebekendtgørelsen § 66, stk. 4 ("Karakteren for en
 * afsluttende, intern prøve").
 */
export function maksKarakterer(slags: Slags): number {
  return slags === 'SRP' || slags === 'GF' ? 1 : MAKS_KARAKTERER;
}

export function erKarakter(vaerdi: unknown): vaerdi is Karakter {
  return typeof vaerdi === 'number' && (KARAKTERER as readonly number[]).includes(vaerdi);
}

/** "12", "7", "02", "00" eller "-3" */
export function karakterTekst(karakter: Karakter): string {
  if (karakter === 2) return '02';
  if (karakter === 0) return '00';
  return String(karakter);
}

/**
 * Et tal med komma og et fast antal decimaler, fx "7,46". Resten skæres af
 * (der rundes ned), så tallet aldrig ser større ud, end det er.
 */
export function talTekst(tal: number, decimaler = 2): string {
  const faktor = 10 ** decimaler;
  // Den lille ekstra værdi tager højde for regnefejl, fx 7,46 gemt som 7,4599999…
  const afskaaret = Math.floor(tal * faktor + 1e-9) / faktor;
  const tekst = afskaaret.toFixed(decimaler).replace('.', ',');
  return tekst === `-${(0).toFixed(decimaler).replace('.', ',')}` ? tekst.slice(1) : tekst;
}

/** Læser gemte data. Det, der ikke giver mening, springes over. */
export function laesGennemsnit(data: unknown): GennemsnitData {
  const liste = (data as Partial<GennemsnitData> | null)?.fag;
  if (!Array.isArray(liste)) return { fag: [] };
  const fag: Fag[] = [];
  const brugte = new Set<string>();
  for (const raa of liste) {
    const slags = SLAGS.includes(raa?.slags) ? (raa.slags as Slags) : null;
    if (!slags) continue;
    let id = typeof raa.id === 'string' && raa.id ? raa.id : '';
    if (!id || brugte.has(id)) id = nytId(brugte);
    brugte.add(id);
    const navn = typeof raa.navn === 'string' ? raa.navn.trim().slice(0, MAKS_NAVN) : '';
    const karakterer = (Array.isArray(raa.karakterer) ? raa.karakterer : [])
      .slice(0, maksKarakterer(slags))
      .map((k: unknown) => (erKarakter(k) ? k : null));
    fag.push({ id, navn, slags, karakterer: karakterer.length > 0 ? karakterer : [null] });
    if (fag.length === MAKS_FAG) break;
  }
  return { fag };
}

export function nytId(brugte: ReadonlySet<string>, tilfaeldig: () => number = Math.random): string {
  for (;;) {
    const id = tilfaeldig().toString(36).slice(2, 10).padEnd(8, '0');
    if (!brugte.has(id)) return id;
  }
}

export interface Resultat {
  /** Antal karakterer, der er regnet med */
  antal: number;
  /** Summen af vægtene */
  vaegte: number;
  /** Det foreløbige eksamensresultat, eller null, hvis der ingen karakterer er */
  foreloebigt: number | null;
  /** Fag på A-niveau med mindst én karakter */
  antalA: number;
  /** 1, 1,03 eller 1,06 */
  faktor: number;
  eksamensresultat: number | null;
  /** Om det foreløbige resultat er mindst 2,0 */
  bestaaet: boolean | null;
}

/** Faktoren for ekstra fag på A-niveau (prøvebekendtgørelsen § 68, stk. 1) */
export function faktorForA(antalA: number): number {
  if (antalA >= 6) return 1.06;
  if (antalA === 5) return 1.03;
  return 1;
}

export function beregn(fag: readonly Fag[]): Resultat {
  let sum = 0;
  let vaegte = 0;
  let antal = 0;
  let antalA = 0;
  for (const et of fag) {
    const valgte = et.karakterer.filter(erKarakter);
    if (valgte.length === 0) continue;
    if (et.slags === 'A') antalA += 1;
    // Vægten deles ligeligt mellem fagets karakterer
    const vaegt = VAEGT[et.slags] / valgte.length;
    for (const karakter of valgte) {
      sum += karakter * vaegt;
      vaegte += vaegt;
      antal += 1;
    }
  }
  const foreloebigt = vaegte > 0 ? sum / vaegte : null;
  const faktor = faktorForA(antalA);
  return {
    antal,
    vaegte,
    foreloebigt,
    antalA,
    faktor,
    eksamensresultat: foreloebigt === null ? null : foreloebigt * faktor,
    // Små afrundingsfejl i kommatal må ikke gøre 2,0 til 1,9999…
    bestaaet: foreloebigt === null ? null : foreloebigt >= 2 - 1e-9,
  };
}

/**
 * Fag fra pensumtjeklisten, der ikke allerede står i listen. Et fag er det
 * samme, hvis navn og niveau er det samme (uden forskel på store og små bogstaver).
 */
export function fagFraPensum(
  pensumFag: readonly { navn: string; niveau: 'A' | 'B' | 'C' }[],
  eksisterende: readonly Fag[],
  brugte: Set<string>,
): Fag[] {
  const noegle = (navn: string, slags: string) => `${navn.trim().toLocaleLowerCase('da')}|${slags}`;
  const findes = new Set(eksisterende.map((f) => noegle(f.navn, f.slags)));
  const nye: Fag[] = [];
  for (const p of pensumFag) {
    const k = noegle(p.navn, p.niveau);
    if (findes.has(k)) continue;
    findes.add(k);
    const id = nytId(brugte);
    brugte.add(id);
    nye.push({ id, navn: p.navn.trim().slice(0, MAKS_NAVN), slags: p.niveau, karakterer: [null] });
  }
  return nye;
}
