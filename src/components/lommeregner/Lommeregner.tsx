// Lommeregneren (projektplanen, afsnit 6.4). Udtrykket skrives med dansk
// skrivemåde, der ligner GeoGebras (src/lib/graf/udtryk.ts). Den valgte
// vinkelenhed og historikken gemmes i localStorage under gh:v1:lommeregner.
//
// Knapperne til de tegn, der er svære at skrive på en telefon, tager ikke
// fokus fra feltet, så tastaturet ikke springer op og ned.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { TargetedEvent } from 'preact';
import { formaterSvar, svarSomTekst } from '../../lib/graf/tal';
import { regnUd, UdtrykFejl, type Vinkelenhed } from '../../lib/graf/udtryk';
import { gem, hentJson, kanGemme, NOEGLER } from '../../lib/lager';
import { laesLommeregner, saetInd, sletFoer, tilfoej, type LommeregnerData, type Regnestykke } from '../../lib/lommeregner';

interface Tast {
  vis: string;
  indsaet: string;
  /** Det, en skærmlæser siger, hvis det ikke står på knappen */
  navn?: string;
}

const FUNKTIONSTASTER: Tast[] = [
  { vis: 'sin', indsaet: 'sin(' },
  { vis: 'cos', indsaet: 'cos(' },
  { vis: 'tan', indsaet: 'tan(' },
  { vis: 'ln', indsaet: 'ln(' },
  { vis: 'log', indsaet: 'log(' },
  { vis: '√', indsaet: 'sqrt(', navn: 'kvadratrod' },
];

const TEGNTASTER: Tast[] = [
  { vis: 'π', indsaet: 'π', navn: 'pi' },
  { vis: '^', indsaet: '^', navn: 'opløftet i' },
  { vis: '°', indsaet: '°', navn: 'grader' },
  { vis: ';', indsaet: '; ', navn: 'semikolon' },
  { vis: '(', indsaet: '(', navn: 'venstre parentes' },
  { vis: ')', indsaet: ')', navn: 'højre parentes' },
];

const VINKELNAVN: Record<Vinkelenhed, string> = { grader: 'grader', radianer: 'radianer' };

/** Et svar, fx "1,5 · 10^12", hvor eksponenten står hævet */
function VisSvar({ tekst }: { tekst: string }) {
  const [tal, eksponent] = tekst.split('^');
  if (eksponent === undefined) return <>{tal}</>;
  return (
    <>
      {tal}
      <span class="skjult-visuelt"> opløftet i </span>
      <sup>{eksponent}</sup>
    </>
  );
}

/** Svaret som tekst, der kan sættes ind i et nyt regnestykke, eller null */
function svarTilIndsaetning(svar: string): string | null {
  if (!/^[−\d]/.test(svar)) return null; // "ikke defineret" og ∞
  const tekst = svar.replace(' · ', '·');
  return svar.startsWith('−') ? `(${tekst})` : tekst;
}

export default function Lommeregner() {
  const [data, setData] = useState<LommeregnerData>(() => laesLommeregner(hentJson(NOEGLER.lommeregner)));
  const [tekst, setTekst] = useState('');
  const [resultat, setResultat] = useState<Regnestykke | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  const [kanIkkeGemme, setKanIkkeGemme] = useState(false);
  const [bekraeftSletning, setBekraeftSletning] = useState(false);
  const felt = useRef<HTMLInputElement>(null);
  /** Markørens plads, når feltet ikke har fokus */
  const markoer = useRef<{ start: number; slut: number } | null>(null);
  const nyMarkoer = useRef<number | null>(null);

  useEffect(() => {
    setKanIkkeGemme(!kanGemme());
  }, []);

  useEffect(() => {
    if (!gem(NOEGLER.lommeregner, JSON.stringify(data))) setKanIkkeGemme(true);
  }, [data]);

  // Sæt markøren efter det, en knap har sat ind. Det skal ske med det samme,
  // før man skriver videre, ellers hopper markøren tilbage
  useLayoutEffect(() => {
    const el = felt.current;
    const m = nyMarkoer.current;
    if (!el || m === null) return;
    nyMarkoer.current = null;
    markoer.current = { start: m, slut: m };
    if (document.activeElement === el) el.setSelectionRange(m, m);
  }, [tekst]);

  // Svaret, mens man skriver. Fejl vises først, når man trykker =
  const forhaandsvisning = useMemo(() => {
    if (tekst.trim() === '') return null;
    try {
      const r = regnUd(tekst, { vinkel: data.vinkel });
      return { svar: svarSomTekst(formaterSvar(r.vaerdi)), vinkel: r.brugerVinkler ? data.vinkel : null };
    } catch {
      return null;
    }
  }, [tekst, data.vinkel]);

  function hentMarkoer(): { start: number; slut: number } {
    const el = felt.current;
    if (el && document.activeElement === el) {
      return { start: el.selectionStart ?? tekst.length, slut: el.selectionEnd ?? tekst.length };
    }
    return markoer.current ?? { start: tekst.length, slut: tekst.length };
  }

  function skift(ny: { tekst: string; markoer: number }) {
    nyMarkoer.current = ny.markoer;
    setTekst(ny.tekst);
    setFejl(null);
  }

  function indsaet(tegn: string) {
    const { start, slut } = hentMarkoer();
    skift(saetInd(tekst, start, slut, tegn));
  }

  function slet() {
    const { start, slut } = hentMarkoer();
    skift(sletFoer(tekst, start, slut));
  }

  function ryd() {
    skift({ tekst: '', markoer: 0 });
    setResultat(null);
  }

  function regn(haendelse: TargetedEvent<HTMLFormElement>) {
    haendelse.preventDefault();
    try {
      const r = regnUd(tekst, { vinkel: data.vinkel });
      const nyt: Regnestykke = {
        udtryk: tekst.trim().replace(/=\s*$/, '').trim(),
        svar: svarSomTekst(formaterSvar(r.vaerdi)),
        vinkel: r.brugerVinkler ? data.vinkel : null,
      };
      setResultat(nyt);
      setFejl(null);
      setData((d) => ({ ...d, historik: tilfoej(d.historik, nyt) }));
    } catch (e) {
      if (!(e instanceof UdtrykFejl)) throw e;
      setResultat(null);
      setFejl(e.message);
    }
  }

  function vaelgVinkel(vinkel: Vinkelenhed) {
    setData((d) => ({ ...d, vinkel }));
    setResultat(null);
  }

  function brugIgen(post: Regnestykke) {
    skift({ tekst: post.udtryk, markoer: post.udtryk.length });
    setResultat(null);
    felt.current?.scrollIntoView({ block: 'nearest' });
  }

  function sletHistorik() {
    if (!bekraeftSletning) {
      setBekraeftSletning(true);
      return;
    }
    setData((d) => ({ ...d, historik: [] }));
    setBekraeftSletning(false);
  }

  // Knapperne må ikke tage fokus fra feltet
  const beholdFokus = (e: MouseEvent) => e.preventDefault();

  const vist = resultat ?? (forhaandsvisning && !fejl ? { ...forhaandsvisning, udtryk: tekst } : null);

  return (
    <div class="lr">
      <div class="lr-vinkel" role="group" aria-label="Vinkelenhed">
        {(['grader', 'radianer'] as const).map((v) => (
          <button
            type="button"
            class="lr-vinkel-knap"
            aria-pressed={data.vinkel === v}
            onClick={() => vaelgVinkel(v)}
            key={v}
          >
            {v === 'grader' ? 'Grader' : 'Radianer'}
          </button>
        ))}
      </div>

      <form class="lr-regn" onSubmit={regn}>
        <label class="lr-etiket" for="lr-felt">
          Regnestykke
        </label>
        <input
          id="lr-felt"
          ref={felt}
          class="lr-felt"
          type="text"
          value={tekst}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          enterKeyHint="go"
          placeholder="fx 2 · sin(30) + nroot(8; 3)"
          aria-describedby="lr-svar"
          aria-invalid={fejl !== null}
          onInput={(e) => {
            setTekst(e.currentTarget.value);
            setFejl(null);
            setResultat(null);
          }}
          onBlur={(e) => {
            const el = e.currentTarget;
            markoer.current = { start: el.selectionStart ?? el.value.length, slut: el.selectionEnd ?? el.value.length };
          }}
        />

        <div id="lr-svar" class="lr-svar" aria-live="polite">
          {fejl ? (
            <p class="lr-fejl">{fejl}</p>
          ) : vist ? (
            <p class={resultat ? 'lr-resultat' : 'lr-resultat lr-resultat-foreloebigt'}>
              <span class="lr-lig">=</span> <VisSvar tekst={vist.svar} />
              {vist.vinkel && <span class="lr-enhed">regnet i {VINKELNAVN[vist.vinkel]}</span>}
            </p>
          ) : (
            <p class="lr-resultat lr-resultat-tomt">Svaret kommer her.</p>
          )}
        </div>

        <div class="lr-taster">
          {[...FUNKTIONSTASTER, ...TEGNTASTER].map((t) => (
            <button
              type="button"
              class="lr-tast"
              aria-label={t.navn}
              onMouseDown={beholdFokus}
              onClick={() => indsaet(t.indsaet)}
              key={t.vis}
            >
              {t.vis}
            </button>
          ))}
          <button type="button" class="lr-tast lr-tast-svag" onMouseDown={beholdFokus} onClick={ryd}>
            Ryd
          </button>
          <button
            type="button"
            class="lr-tast lr-tast-svag"
            aria-label="Slet tegnet før markøren"
            onMouseDown={beholdFokus}
            onClick={slet}
          >
            ⌫
          </button>
          <button type="submit" class="lr-tast lr-tast-lig" onMouseDown={beholdFokus}>
            =
          </button>
        </div>
      </form>

      <section class="lr-historik" aria-labelledby="lr-historik-titel">
        <h2 id="lr-historik-titel">Historik</h2>
        {kanIkkeGemme && (
          <p class="lr-note">Din browser vil ikke gemme historikken, så den forsvinder, når du lukker siden.</p>
        )}
        {data.historik.length === 0 ? (
          <p class="lr-note">Dine regnestykker kommer her, når du trykker =.</p>
        ) : (
          <>
            <ol class="lr-historik-liste">
              {data.historik.map((post, i) => {
                const indsaetning = svarTilIndsaetning(post.svar);
                return (
                  <li class="lr-post" key={`${i}-${post.udtryk}`}>
                    <button
                      type="button"
                      class="lr-post-udtryk"
                      onClick={() => brugIgen(post)}
                      aria-label={`Brug ${post.udtryk} igen`}
                    >
                      <span class="lr-post-tekst">{post.udtryk}</span>
                      <span class="lr-post-svar">
                        = <VisSvar tekst={post.svar} />
                        {post.vinkel && <span class="lr-enhed"> ({VINKELNAVN[post.vinkel]})</span>}
                      </span>
                    </button>
                    {indsaetning && (
                      <button
                        type="button"
                        class="lr-post-brug"
                        onMouseDown={beholdFokus}
                        onClick={() => indsaet(indsaetning)}
                        aria-label={`Sæt svaret ${post.svar} ind i feltet`}
                      >
                        Brug svar
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
            <button type="button" class="lr-slet" onClick={sletHistorik} onBlur={() => setBekraeftSletning(false)}>
              {bekraeftSletning ? 'Tryk igen for at slette' : 'Slet historikken'}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
