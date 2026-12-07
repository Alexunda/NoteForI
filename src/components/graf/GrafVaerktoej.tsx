// Grafværktøjet (projektplanen, afsnit 6.4). Man skriver op til fire
// forskrifter, og andre bogstaver end x får en skyder. Under grafen kan man
// finde nulpunkter, skæringspunkter, lokale maksima og minima,
// funktionsværdier og tangenter i det viste udsnit. Alt regnes numerisk
// (src/lib/graf/analyse.ts), og de fundne punkter markeres på grafen.
//
// Forskrifterne gemmes i localStorage under gh:v1:graf.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { VAERKTOEJSLINKS, type VaerktoejsLink } from '../../data/vaerktoejslinks';
import { ekstrema, nulpunkter, skaeringspunkter, tangent, type Funktion } from '../../lib/graf/analyse';
import { formaterFundet, formaterPunkt } from '../../lib/graf/tal';
import { fortolk, regnUd, UdtrykFejl, type Forskrift } from '../../lib/graf/udtryk';
import type { Visning } from '../../lib/graf/visning';
import { laesGrafvaerktoej, MAKS_FORSKRIFTER, NAVNE } from '../../lib/grafvaerktoej';
import { gem, hentJson, NOEGLER } from '../../lib/lager';
import { url } from '../../lib/sti';
import { Ikon } from '../pensum/Ikon';
import Graf, { FARVER, STREGER, type GrafFunktion, type GrafHjaelpelinje, type GrafPunkt } from './Graf';

type Opgave = 'nulpunkter' | 'skaering' | 'ekstrema' | 'vaerdi' | 'tangent';

const OPGAVER: { id: Opgave; navn: string }[] = [
  { id: 'nulpunkter', navn: 'Nulpunkter' },
  { id: 'skaering', navn: 'Skæringspunkter' },
  { id: 'ekstrema', navn: 'Maks og min' },
  { id: 'vaerdi', navn: 'Funktionsværdi' },
  { id: 'tangent', navn: 'Tangent' },
];

/** Højst så mange punkter vises. Flere betyder, at man skal zoome ind */
const MAKS_PUNKTER = 20;

type Fortolket = { forskrift: Forskrift; fejl: null } | { forskrift: null; fejl: string | null };

interface Resultat {
  linjer: string[];
  note?: string;
  punkter: GrafPunkt[];
  hjaelpelinjer: GrafHjaelpelinje[];
  link?: VaerktoejsLink;
}

/** En lille streg i kurvens farve og mønster, som i grafens forklaring */
function Streg({ nr }: { nr: number }) {
  return (
    <svg class="gv-streg" width="32" height="12" viewBox="0 0 32 12" aria-hidden="true" focusable="false">
      <line
        x1="3"
        y1="6"
        x2="29"
        y2="6"
        style={{ stroke: `var(${FARVER[nr % FARVER.length]})` }}
        stroke-width="3"
        stroke-linecap="round"
        stroke-dasharray={STREGER[nr % STREGER.length].join(' ') || undefined}
      />
    </svg>
  );
}

/** En række knapper, hvor én er valgt */
function Valg<T extends string | number>({
  etiket,
  muligheder,
  valgt,
  onValg,
}: {
  etiket: string;
  muligheder: { id: T; navn: string }[];
  valgt: T;
  onValg: (id: T) => void;
}) {
  return (
    <div class="gv-valg" role="group" aria-label={etiket}>
      <span class="gv-valg-etiket" aria-hidden="true">
        {etiket}
      </span>
      <div class="gv-valg-knapper">
        {muligheder.map((m) => (
          <button
            type="button"
            class="vaerktoej-knap gv-valg-knap"
            aria-pressed={m.id === valgt}
            onClick={() => onValg(m.id)}
            key={m.id}
          >
            {m.navn}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Tangentens ligning, fx "y = 6 · x − 9" */
function tangentTekst(a: number, b: number, decimaler: number): string {
  const aTekst = formaterFundet(a, decimaler);
  const bTekst = formaterFundet(Math.abs(b), decimaler);
  if (aTekst === '0') return `y = ${formaterFundet(b, decimaler)}`;
  if (bTekst === '0') return `y = ${aTekst} · x`;
  return `y = ${aTekst} · x ${b < 0 ? '−' : '+'} ${bTekst}`;
}

export default function GrafVaerktoej() {
  const [gemt] = useState(() => laesGrafvaerktoej(hentJson(NOEGLER.graf)));
  const [forskrifter, saetForskrifter] = useState<string[]>(gemt.forskrifter);
  const [vaerdier, saetVaerdier] = useState<Record<string, number>>({});
  const [visning, saetVisning] = useState<Visning>({ xMin: -10, xMax: 10, yMin: -10, yMax: 10 });
  const [opgave, saetOpgave] = useState<Opgave>('nulpunkter');
  const [valgt, saetValgt] = useState(0);
  const [anden, saetAnden] = useState(1);
  const [x0Tekst, saetX0Tekst] = useState('1');
  const [flere, saetFlere] = useState(false);

  useEffect(() => {
    gem(NOEGLER.graf, JSON.stringify({ forskrifter, data: gemt.data }));
  }, [forskrifter]);

  const fortolkede = useMemo<Fortolket[]>(
    () =>
      forskrifter.map((tekst) => {
        if (tekst.trim() === '') return { forskrift: null, fejl: null };
        try {
          return { forskrift: fortolk(tekst), fejl: null };
        } catch (e) {
          if (!(e instanceof UdtrykFejl)) throw e;
          return { forskrift: null, fejl: e.message };
        }
      }),
    [forskrifter],
  );

  // Kun de forskrifter, der kan tegnes. Farven følger rækken, så f altid har den første farve
  const grafFunktioner = useMemo<GrafFunktion[]>(
    () => forskrifter.flatMap((tekst, i) => (fortolkede[i].forskrift ? [{ forskrift: tekst, farve: i }] : [])),
    [forskrifter, fortolkede],
  );

  const gyldige = fortolkede.flatMap((f, i) => (f.forskrift ? [{ id: i, navn: NAVNE[i] as string }] : []));
  // Er den valgte graf tom eller ugyldig, bruges den første, der kan tegnes
  const valgtId = gyldige.some((g) => g.id === valgt) ? valgt : (gyldige[0]?.id ?? 0);
  const andre = gyldige.filter((g) => g.id !== valgtId);
  const andenId = andre.some((g) => g.id === anden) ? anden : (andre[0]?.id ?? -1);
  const funktion = (i: number): Funktion | null => {
    const f = fortolkede[i]?.forskrift;
    return f ? (x) => f.vaerdi(x, vaerdier) : null;
  };

  const decimaler = flere ? 6 : 2;
  const resultat = useMemo<Resultat | { fejl: string } | null>(() => {
    const f = funktion(valgtId);
    if (!f) return null;
    const navn = NAVNE[valgtId];
    const { xMin: a, xMax: b } = visning;
    const iUdsnittet = `Fundet mellem x = ${formaterFundet(a, 2)} og x = ${formaterFundet(b, 2)}, altså i det udsnit, grafen viser. Svarene er tilnærmede.`;
    const forMange = (antal: number) =>
      antal > MAKS_PUNKTER ? ` Der er mere end ${MAKS_PUNKTER}, så kun de første vises. Zoom ind for at se resten.` : '';

    if (opgave === 'nulpunkter') {
      const xs = nulpunkter(f, a, b);
      return {
        linjer: xs.length === 0 ? [`${navn} har ingen nulpunkter i udsnittet.`] : xs.slice(0, MAKS_PUNKTER).map((x) => `x = ${formaterFundet(x, decimaler)}`),
        note: iUdsnittet + forMange(xs.length),
        punkter: xs.slice(0, MAKS_PUNKTER).map((x) => ({ x, y: 0, farve: valgtId, slags: 'markering' })),
        hjaelpelinjer: [],
        link: VAERKTOEJSLINKS.nulpunkt,
      };
    }

    if (opgave === 'skaering') {
      const g = funktion(andenId);
      if (!g || andenId === valgtId) return { fejl: 'Vælg to forskellige grafer.' };
      const punkter = skaeringspunkter(f, g, a, b);
      return {
        linjer:
          punkter.length === 0
            ? [`Graferne for ${navn} og ${NAVNE[andenId]} skærer ikke hinanden i udsnittet.`]
            : punkter.slice(0, MAKS_PUNKTER).map((p) => formaterPunkt(p.x, p.y, decimaler)),
        note: iUdsnittet + forMange(punkter.length),
        punkter: punkter.slice(0, MAKS_PUNKTER).map((p) => ({ ...p, farve: valgtId, slags: 'markering' })),
        hjaelpelinjer: [],
      };
    }

    if (opgave === 'ekstrema') {
      const fundne = ekstrema(f, a, b);
      return {
        linjer:
          fundne.length === 0
            ? [`${navn} har ingen lokale maksima eller minima i udsnittet.`]
            : fundne
                .slice(0, MAKS_PUNKTER)
                .map((e) => `Lokalt ${e.type}: ${formaterPunkt(e.x, e.y, decimaler)}`),
        note: iUdsnittet + forMange(fundne.length),
        punkter: fundne.slice(0, MAKS_PUNKTER).map((e) => ({ x: e.x, y: e.y, farve: valgtId, slags: 'markering' })),
        hjaelpelinjer: [],
        link: VAERKTOEJSLINKS.ekstremum,
      };
    }

    // Funktionsværdi og tangent i et x, man selv skriver
    let x0: number;
    try {
      x0 = regnUd(x0Tekst, { vinkel: 'radianer' }).vaerdi;
    } catch (e) {
      if (!(e instanceof UdtrykFejl)) throw e;
      return { fejl: `Skriv et tal ved x, fx 2 eller π/2. ${e.message}` };
    }
    if (!Number.isFinite(x0)) return { fejl: 'Skriv et tal ved x, fx 2 eller π/2.' };
    const x0Vist = formaterFundet(x0, decimaler);

    if (opgave === 'vaerdi') {
      const y = f(x0);
      return {
        linjer: [Number.isFinite(y) ? `${navn}(${x0Vist}) = ${formaterFundet(y, decimaler)}` : `${navn} er ikke defineret i x = ${x0Vist}.`],
        punkter: Number.isFinite(y) ? [{ x: x0, y, farve: valgtId, slags: 'markering' }] : [],
        hjaelpelinjer: [],
        link: VAERKTOEJSLINKS.funktionsvaerdi,
      };
    }

    const t = tangent(f, x0);
    if (!t) {
      return {
        linjer: [`Grafen for ${navn} har ingen tangent i x = ${x0Vist}. Enten er ${navn} ikke defineret der, eller også har grafen et knæk.`],
        punkter: [],
        hjaelpelinjer: [],
        link: VAERKTOEJSLINKS.tangent,
      };
    }
    return {
      linjer: [
        tangentTekst(t.a, t.b, decimaler),
        `Hældningen er ${navn}'(${x0Vist}) = ${formaterFundet(t.a, decimaler)}.`,
        `Tangenten rører grafen i ${formaterPunkt(t.x0, t.y0, decimaler)}.`,
      ],
      note: 'Hældningen er regnet ud tilnærmet.',
      punkter: [{ x: t.x0, y: t.y0, farve: valgtId, slags: 'markering' }],
      hjaelpelinjer: [{ f: (x) => t.a * x + t.b, farve: valgtId }],
      link: VAERKTOEJSLINKS.tangent,
    };
  }, [opgave, valgtId, andenId, x0Tekst, visning, vaerdier, fortolkede, decimaler]);

  const punkter = resultat && 'punkter' in resultat ? resultat.punkter : [];
  const hjaelpelinjer = resultat && 'hjaelpelinjer' in resultat ? resultat.hjaelpelinjer : [];

  function retForskrift(i: number, tekst: string) {
    saetForskrifter((liste) => liste.map((f, j) => (j === i ? tekst : f)));
  }

  function fjernForskrift(i: number) {
    saetForskrifter((liste) => liste.filter((_, j) => j !== i));
    if (valgt >= i && valgt > 0) saetValgt(valgt - 1);
    if (anden >= i && anden > 0) saetAnden(anden - 1);
  }

  function tilfoejForskrift() {
    saetForskrifter((liste) => (liste.length < MAKS_FORSKRIFTER ? [...liste, ''] : liste));
    // Fokus i det nye felt, når det er tegnet
    requestAnimationFrame(() => document.getElementById(`gv-forskrift-${forskrifter.length}`)?.focus());
  }

  return (
    <div class="gv">
      <Graf
        id="gv-graf"
        titel="Grafværktøj"
        funktioner={grafFunktioner}
        enFinger
        vaerdier={vaerdier}
        onVaerdier={saetVaerdier}
        onVisning={saetVisning}
        punkter={punkter}
        hjaelpelinjer={hjaelpelinjer}
        skjulForklaring
      />

      <section class="gv-sektion" aria-labelledby="gv-forskrifter-titel">
        <h2 id="gv-forskrifter-titel">Forskrifter</h2>
        <ol class="gv-forskrifter">
          {forskrifter.map((tekst, i) => {
            const fejl = fortolkede[i].fejl;
            return (
              <li class="gv-forskrift" key={i}>
                <div class="gv-forskrift-raekke">
                  <Streg nr={i} />
                  <label class="gv-forskrift-navn" for={`gv-forskrift-${i}`}>
                    {NAVNE[i]}(x) =
                  </label>
                  <input
                    id={`gv-forskrift-${i}`}
                    class="gv-felt"
                    type="text"
                    value={tekst}
                    autocomplete="off"
                    autocapitalize="off"
                    spellcheck={false}
                    placeholder="fx 2x + 1"
                    aria-invalid={fejl !== null}
                    aria-describedby={fejl ? `gv-fejl-${i}` : undefined}
                    onInput={(e) => retForskrift(i, e.currentTarget.value)}
                  />
                  {forskrifter.length > 1 && (
                    <button
                      type="button"
                      class="vaerktoej-knap gv-fjern"
                      aria-label={`Fjern ${NAVNE[i]}`}
                      onClick={() => fjernForskrift(i)}
                    >
                      <Ikon navn="skraldespand" />
                    </button>
                  )}
                </div>
                {fejl && (
                  <p class="gv-fejl" id={`gv-fejl-${i}`}>
                    {fejl}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        {forskrifter.length < MAKS_FORSKRIFTER && (
          <button type="button" class="vaerktoej-knap" onClick={tilfoejForskrift}>
            <Ikon navn="plus" />
            Tilføj forskrift
          </button>
        )}
      </section>

      <section class="gv-sektion" aria-labelledby="gv-undersoeg-titel">
        <h2 id="gv-undersoeg-titel">Undersøg grafen</h2>
        {gyldige.length === 0 ? (
          <p class="gv-note">Skriv en forskrift først.</p>
        ) : (
          <>
            <Valg etiket="Find" muligheder={OPGAVER} valgt={opgave} onValg={saetOpgave} />
            <Valg
              etiket={opgave === 'skaering' ? 'Grafen for' : 'Graf'}
              muligheder={gyldige}
              valgt={valgtId}
              onValg={saetValgt}
            />
            {opgave === 'skaering' &&
              (andre.length === 0 ? (
                <p class="gv-note">Skriv en forskrift mere, så du har to grafer, der kan skære hinanden.</p>
              ) : (
                <Valg etiket="og grafen for" muligheder={andre} valgt={andenId} onValg={saetAnden} />
              ))}
            {(opgave === 'vaerdi' || opgave === 'tangent') && (
              <div class="gv-x0">
                <label for="gv-x0">x =</label>
                <input
                  id="gv-x0"
                  class="gv-felt"
                  type="text"
                  inputMode="decimal"
                  value={x0Tekst}
                  autocomplete="off"
                  onInput={(e) => saetX0Tekst(e.currentTarget.value)}
                />
              </div>
            )}

            <div class="gv-resultat" aria-live="polite">
              {resultat && 'fejl' in resultat ? (
                <p class="gv-fejl">{resultat.fejl}</p>
              ) : resultat ? (
                <>
                  <ul class="gv-resultat-liste">
                    {resultat.linjer.map((linje) => (
                      <li key={linje}>{linje}</li>
                    ))}
                  </ul>
                  {resultat.note && <p class="gv-note">{resultat.note}</p>}
                  {resultat.link && (
                    <p class="gv-link">
                      <a href={url(resultat.link.sti)}>{resultat.link.tekst}</a>
                    </p>
                  )}
                </>
              ) : null}
            </div>

            <label class="gv-flere">
              <input type="checkbox" checked={flere} onChange={(e) => saetFlere(e.currentTarget.checked)} />
              Vis flere decimaler
            </label>
          </>
        )}
      </section>
    </div>
  );
}
