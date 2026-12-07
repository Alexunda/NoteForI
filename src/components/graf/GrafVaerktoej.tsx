// Grafværktøjet (projektplanen, afsnit 6.4). Man skriver op til fire
// forskrifter, og andre bogstaver end x får en skyder. Under grafen kan man
// finde nulpunkter, skæringspunkter, lokale maksima og minima,
// funktionsværdier og tangenter i det viste udsnit. Alt regnes numerisk
// (src/lib/graf/analyse.ts), og de fundne punkter markeres på grafen.
//
// Under det kan man lave regression på data, der er skrevet eller sat ind fra
// et regneark (src/lib/regression.ts). Datapunkterne og modellen tegnes på
// grafen, og afvigelserne står i en tabel.
//
// Forskrifterne, dataene og den valgte model gemmes i localStorage under
// gh:v1:graf.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { VAERKTOEJSLINKS, type VaerktoejsLink } from '../../data/vaerktoejslinks';
import { ekstrema, nulpunkter, skaeringspunkter, tangent, type Funktion } from '../../lib/graf/analyse';
import { formaterFundet, formaterPunkt } from '../../lib/graf/tal';
import { fortolk, regnUd, UdtrykFejl, type Forskrift } from '../../lib/graf/udtryk';
import type { Visning } from '../../lib/graf/visning';
import { laesGrafvaerktoej, MAKS_FORSKRIFTER, MODELTYPER, NAVNE } from '../../lib/grafvaerktoej';
import {
  afvigelser,
  forskrift,
  laesData,
  PARAMETERNAVNE,
  parameterTekst,
  regression,
  RegressionFejl,
  type Afvigelse,
  type Model,
  type Modeltype,
} from '../../lib/regression';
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

const MODELNAVNE: Record<Modeltype, string> = {
  lineaer: 'Lineær',
  eksponentiel: 'Eksponentiel',
  potens: 'Potens',
  andengrad: 'Andengrads',
  sinus: 'Sinus',
};

/** Modellens form med de navne, formelsamlingen bruger */
const MODELFORM: Record<Modeltype, string> = {
  lineaer: 'f(x) = a · x + b',
  eksponentiel: 'f(x) = b · a^x',
  potens: 'f(x) = b · x^a',
  andengrad: 'f(x) = a · x^2 + b · x + c',
  sinus: 'f(x) = A · sin(ω · x + φ) + d',
};

const MODELLINKS: Record<Modeltype, VaerktoejsLink[]> = {
  lineaer: [VAERKTOEJSLINKS.lineaerRegression, VAERKTOEJSLINKS.lineaer],
  eksponentiel: [VAERKTOEJSLINKS.regressionsmodel, VAERKTOEJSLINKS.eksponentiel],
  potens: [VAERKTOEJSLINKS.regressionsmodel, VAERKTOEJSLINKS.potens],
  andengrad: [VAERKTOEJSLINKS.regressionsmodel, VAERKTOEJSLINKS.andengrad],
  sinus: [VAERKTOEJSLINKS.regressionsmodel, VAERKTOEJSLINKS.harmonisk],
};

/** Fra mindste til største tal med lidt luft, så punkterne ikke ligger på kanten */
function spaend(tal: number[]): [number, number] {
  const min = Math.min(...tal);
  const max = Math.max(...tal);
  const luft = (max - min) * 0.15 || Math.max(1, Math.abs(min) * 0.1);
  return [min - luft, max + luft];
}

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
  const [data, saetData] = useState(gemt.data);
  const [modeltype, saetModeltype] = useState<Modeltype>(gemt.model);
  const [udsnit, saetUdsnit] = useState<{ x: [number, number]; y: [number, number]; nr: number }>({
    x: [-10, 10],
    y: [-10, 10],
    nr: 0,
  });
  const [tegnBesked, saetTegnBesked] = useState<string | null>(null);
  /** Sat, når data er sat ind, så grafen viser dem, når de er læst */
  const visEfterIndsaetning = useRef(false);

  useEffect(() => {
    gem(NOEGLER.graf, JSON.stringify({ forskrifter, data, model: modeltype }));
  }, [forskrifter, data, modeltype]);

  const laest = useMemo(() => (data.trim() === '' ? null : laesData(data)), [data]);
  const reg = useMemo<{ model: Model; afvigelser: Afvigelse[] } | { fejl: string } | null>(() => {
    if (!laest || laest.fejl.length > 0 || laest.punkter.length === 0) return null;
    try {
      const model = regression(modeltype, laest.punkter);
      return { model, afvigelser: afvigelser(model, laest.punkter) };
    } catch (e) {
      if (!(e instanceof RegressionFejl)) throw e;
      return { fejl: e.message };
    }
  }, [laest, modeltype]);

  function visData() {
    if (!laest || laest.punkter.length === 0) return;
    saetUdsnit((u) => ({
      x: spaend(laest.punkter.map((p) => p.x)),
      y: spaend(laest.punkter.map((p) => p.y)),
      nr: u.nr + 1,
    }));
  }

  useEffect(() => {
    if (visEfterIndsaetning.current && laest && laest.punkter.length > 0) visData();
    visEfterIndsaetning.current = false;
  }, [laest]);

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

  // Datapunkterne og modellen tegnes sammen med det, der er fundet under "Undersøg grafen"
  const punkter = useMemo<GrafPunkt[]>(
    () => [
      ...(laest?.punkter ?? []).map((p): GrafPunkt => ({ ...p, slags: 'data' })),
      ...(resultat && 'punkter' in resultat ? resultat.punkter : []),
    ],
    [laest, resultat],
  );
  const hjaelpelinjer = useMemo<GrafHjaelpelinje[]>(
    () => [
      ...(reg && 'model' in reg ? [{ f: reg.model.f, farve: 'tekst' as const, fuld: true }] : []),
      ...(resultat && 'hjaelpelinjer' in resultat ? resultat.hjaelpelinjer : []),
    ],
    [reg, resultat],
  );

  function tegnModel(model: Model) {
    const tekst = forskrift(model, 10);
    const tom = forskrifter.findIndex((f) => f.trim() === '');
    const plads = tom >= 0 ? tom : forskrifter.length;
    if (plads >= MAKS_FORSKRIFTER) {
      saetTegnBesked('Der er allerede fire forskrifter. Fjern en, så der er plads til modellen.');
      return;
    }
    saetForskrifter((liste) => (plads < liste.length ? liste.map((f, j) => (j === plads ? tekst : f)) : [...liste, tekst]));
    saetValgt(plads);
    saetTegnBesked(`Modellen står nu som ${NAVNE[plads]}(x) under Forskrifter. Du kan fx finde funktionsværdier med den.`);
  }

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
        x={udsnit.x}
        y={udsnit.y}
        nulstil={udsnit.nr}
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

      <section class="gv-sektion" aria-labelledby="gv-regression-titel">
        <h2 id="gv-regression-titel">Regression</h2>
        <label class="gv-etiket" for="gv-data">
          Data med x og y
        </label>
        <p class="gv-note" id="gv-data-hjaelp">
          Kopiér to kolonner fra et regneark, eller skriv ét punkt pr. linje, fx <code>2010; 12,5</code>.
        </p>
        <textarea
          id="gv-data"
          class="gv-felt gv-data"
          rows={6}
          value={data}
          spellcheck={false}
          autocomplete="off"
          aria-describedby="gv-data-hjaelp"
          placeholder={'x\ty\n0\t1\n2\t3\n4\t3\n6\t4'}
          onInput={(e) => {
            saetData(e.currentTarget.value.slice(0, 20_000));
            saetTegnBesked(null);
          }}
          onPaste={() => {
            visEfterIndsaetning.current = true;
          }}
        />
        {laest && laest.fejl.length > 0 && (
          <div class="gv-fejl" role="alert">
            <ul class="gv-fejlliste">
              {laest.fejl.slice(0, 5).map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {laest.fejl.length > 5 && <p>Og {laest.fejl.length - 5} fejl mere.</p>}
          </div>
        )}
        {laest && laest.fejl.length === 0 && (
          <p class="gv-note">
            {laest.punkter.length === 1 ? '1 punkt' : `${laest.punkter.length} punkter`} er læst.{' '}
            {laest.noter.join(' ')}
          </p>
        )}

        <Valg
          etiket="Model"
          muligheder={MODELTYPER.map((m) => ({ id: m, navn: MODELNAVNE[m] }))}
          valgt={modeltype}
          onValg={(m) => {
            saetModeltype(m);
            saetTegnBesked(null);
          }}
        />

        {reg && 'fejl' in reg && <p class="gv-fejl">{reg.fejl}</p>}
        {reg && 'model' in reg && (
          <div class="gv-resultat gv-model" aria-live="polite">
            <p class="gv-note">{MODELFORM[modeltype]}</p>
            <p class="gv-modelforskrift">f(x) = {forskrift(reg.model, flere ? 10 : 4)}</p>
            <ul class="gv-parametre">
              {PARAMETERNAVNE[modeltype].map(([noegle, navn]) => (
                <li key={noegle}>
                  {navn} = {parameterTekst(reg.model.parametre[noegle], flere ? 10 : 4)}
                </li>
              ))}
            </ul>
            {modeltype === 'sinus' && <p class="gv-note">ω og φ er i radianer.</p>}
            {modeltype === 'andengrad' && laest && laest.punkter.some((p) => Math.abs(p.x) >= 100) && (
              <p class="gv-note">
                x-værdierne er store, så selv små afrundinger af a, b og c ændrer f(x) meget. Vis flere decimaler, når du
                regner videre med modellen.
              </p>
            )}
            <p class="gv-links">
              {MODELLINKS[modeltype].map((link) => (
                <a href={url(link.sti)} key={link.sti}>
                  {link.tekst}
                </a>
              ))}
            </p>
            <div class="gv-knapper">
              <button type="button" class="vaerktoej-knap" onClick={() => tegnModel(reg.model)}>
                Brug modellen som forskrift
              </button>
              <button type="button" class="vaerktoej-knap" onClick={visData}>
                Vis dataene på grafen
              </button>
            </div>
            {tegnBesked && <p class="gv-note">{tegnBesked}</p>}

            <details class="gv-afvigelser" open={reg.afvigelser.length <= 12}>
              <summary>Afvigelser for hvert punkt</summary>
              <table class="vaerktoej-tabel">
                <thead>
                  <tr>
                    <th scope="col" class="tal">
                      {laest?.overskrift?.[0] ?? 'x'}
                    </th>
                    <th scope="col" class="tal">
                      {laest?.overskrift?.[1] ?? 'y'} (observeret)
                    </th>
                    <th scope="col" class="tal">
                      Modelværdi
                    </th>
                    <th scope="col" class="tal">
                      Absolut afvigelse
                    </th>
                    <th scope="col" class="tal">
                      Relativ afvigelse
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {reg.afvigelser.map((a, i) => (
                    <tr key={i}>
                      <td class="tal">{formaterFundet(a.x, decimaler)}</td>
                      <td class="tal">{formaterFundet(a.y, decimaler)}</td>
                      <td class="tal">{formaterFundet(a.model, decimaler)}</td>
                      <td class="tal">{formaterFundet(a.absolut, decimaler)}</td>
                      <td class="tal">
                        {Number.isNaN(a.relativ) ? 'ikke defineret' : `${formaterFundet(a.relativ * 100, decimaler)} %`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p class="gv-links">
                <a href={url(VAERKTOEJSLINKS.modelvaerdi.sti)}>{VAERKTOEJSLINKS.modelvaerdi.tekst}</a>
                <a href={url(VAERKTOEJSLINKS.absolutAfvigelse.sti)}>{VAERKTOEJSLINKS.absolutAfvigelse.tekst}</a>
                <a href={url(VAERKTOEJSLINKS.relativAfvigelse.sti)}>{VAERKTOEJSLINKS.relativAfvigelse.tekst}</a>
              </p>
            </details>

            <label class="gv-flere">
              <input type="checkbox" checked={flere} onChange={(e) => saetFlere(e.currentTarget.checked)} />
              Vis flere decimaler
            </label>
          </div>
        )}
        {!laest && (
          <p class="gv-note">
            Når der er data, tegnes punkterne som prikker på grafen og modellen som en kurve i samme farve som teksten.
          </p>
        )}
      </section>
    </div>
  );
}
