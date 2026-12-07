// Links fra grafværktøjets resultater til de emnesider, der forklarer dem.
// Linkene står inde i en Preact-ø, så linktjekket efter buildet ser dem
// ikke. tests/vaerktoejslinks.test.mjs tjekker i stedet, at siden og ankeret
// (begrebet eller formlen) findes.

export interface VaerktoejsLink {
  /** Linkteksten */
  tekst: string;
  /** Stien uden base, fx /fag/matematik/funktioner/#begreb-nulpunkt */
  sti: string;
}

export const VAERKTOEJSLINKS = {
  nulpunkt: { tekst: 'Hvad er et nulpunkt?', sti: '/fag/matematik/funktioner/#begreb-nulpunkt' },
  funktionsvaerdi: { tekst: 'Hvad er en funktionsværdi?', sti: '/fag/matematik/funktioner/#begreb-funktionsvaerdi' },
  ekstremum: {
    tekst: 'Hvad er lokalt maksimum og minimum?',
    sti: '/fag/matematik/monotoniforhold-og-optimering/#begreb-lokalt-maksimum-og-minimum',
  },
  tangent: {
    tekst: 'Tangentens ligning',
    sti: '/fag/matematik/tangenter-og-newtons-metode/#formel-tangentens-ligning-med-a-og-b',
  },
  lineaerRegression: {
    tekst: 'Lineær regressionsmodel',
    sti: '/fag/matematik/regression-og-modeller/#formel-lineaer-regressionsmodel',
  },
  regressionsmodel: { tekst: 'Regressionsmodel', sti: '/fag/matematik/regression-og-modeller/#formel-regressionsmodel' },
  modelvaerdi: { tekst: 'Modelværdi', sti: '/fag/matematik/regression-og-modeller/#formel-modelvaerdi' },
  absolutAfvigelse: { tekst: 'Absolut afvigelse', sti: '/fag/matematik/regression-og-modeller/#formel-absolut-afvigelse' },
  relativAfvigelse: { tekst: 'Relativ afvigelse', sti: '/fag/matematik/regression-og-modeller/#formel-relativ-afvigelse' },
  lineaer: { tekst: 'Lineære funktioner', sti: '/fag/matematik/lineaere-funktioner/#begreb-lineaer-funktion' },
  eksponentiel: {
    tekst: 'Eksponentielle funktioner',
    sti: '/fag/matematik/eksponentielle-funktioner/#begreb-eksponentiel-funktion',
  },
  potens: { tekst: 'Potensfunktioner', sti: '/fag/matematik/potensfunktioner/#begreb-potensfunktion' },
  andengrad: { tekst: 'Andengradspolynomier', sti: '/fag/matematik/andengradspolynomier/#begreb-andengradspolynomium' },
  harmonisk: {
    tekst: 'Harmonisk svingning',
    sti: '/fag/matematik/trigonometriske-funktioner/#formel-harmonisk-svingning',
  },
} as const satisfies Record<string, VaerktoejsLink>;
