// En runde med flashcards: man ser forsiden, vender kortet og siger, om man
// kunne det. Et kort, man ikke kunne, kommer igen sidst i runden (én gang).
// Status gemmes af Flashcards.tsx via onSvar.

import { useEffect, useRef, useState } from 'preact/hooks';

export interface Kort {
  id: string;
  forside: string;
  /** Bagsiden som HTML (begreber fra emnesiderne) eller som tekst (egne kort) */
  bagside: { html: string } | { tekst: string };
  /** Emnet, kortet kommer fra */
  emne?: string;
  /** Link til begrebet på emnesiden */
  url?: string;
  /** false, hvis emnesiden ikke er gennemlæst endnu */
  verificeret?: boolean;
}

interface Props {
  titel: string;
  kort: Kort[];
  onSvar: (id: string, kunne: boolean) => void;
  onSlut: () => void;
}

export default function Runde({ titel, kort, onSvar, onSlut }: Props) {
  const [koe, saetKoe] = useState(() => kort.map((k) => k.id));
  const [nr, saetNr] = useState(0);
  const [vendt, saetVendt] = useState(false);
  const [kunne, saetKunne] = useState(0);
  const [igen, saetIgen] = useState<ReadonlySet<string>>(new Set());
  const forside = useRef<HTMLHeadingElement>(null);
  const bagside = useRef<HTMLDivElement>(null);
  const slutOverskrift = useRef<HTMLHeadingElement>(null);
  const opslag = new Map(kort.map((k) => [k.id, k]));

  const faerdig = nr >= koe.length;
  const aktuelt = faerdig ? null : opslag.get(koe[nr]);

  useEffect(() => {
    if (faerdig) slutOverskrift.current?.focus();
    else if (vendt) bagside.current?.focus();
    else forside.current?.focus();
  }, [nr, vendt, faerdig]);

  function svar(kunneDet: boolean) {
    if (!aktuelt) return;
    onSvar(aktuelt.id, kunneDet);
    if (kunneDet) saetKunne((n) => n + 1);
    // Et kort, man ikke kunne, kommer igen sidst i runden, men kun én gang
    if (!kunneDet && !igen.has(aktuelt.id)) {
      saetKoe((k) => [...k, aktuelt.id]);
      saetIgen((s) => new Set(s).add(aktuelt.id));
    }
    saetVendt(false);
    saetNr((n) => n + 1);
  }

  if (faerdig || !aktuelt) {
    const unikke = kort.length;
    return (
      <section class="fc-runde" aria-labelledby="fc-slut">
        <h2 id="fc-slut" class="fc-overskrift" ref={slutOverskrift} tabIndex={-1}>
          Runden er slut
        </h2>
        <p>
          Du har været igennem {unikke} kort.
          {igen.size === 0
            ? ' Du kunne dem alle i første forsøg.'
            : ` ${igen.size} kort kom igen, fordi du ikke kunne ${igen.size === 1 ? 'det' : 'dem'} første gang.`}
        </p>
        <p class="vaerktoej-note">
          De kort, du kunne, kommer først igen om nogle dage. De andre ligger i boks 1 og er klar igen i dag.
        </p>
        <button type="button" class="vaerktoej-knap vaerktoej-knap-primaer" onClick={onSlut}>
          Tilbage til dækkene
        </button>
      </section>
    );
  }

  return (
    <section class="fc-runde" aria-label={`Øv: ${titel}`}>
      <div class="fc-runde-top">
        <p class="fc-runde-titel">{titel}</p>
        <p class="fc-runde-tal" aria-live="off">
          Kort {Math.min(nr + 1, koe.length)} af {koe.length}
        </p>
      </div>
      <div class="fc-fremgang" aria-hidden="true">
        <div class="fc-fremgang-fyld" style={{ width: `${(nr / koe.length) * 100}%` }} />
      </div>

      <article class={`fc-kort${vendt ? ' fc-vendt' : ''}`}>
        {aktuelt.emne && <p class="fc-emne">{aktuelt.emne}</p>}
        <h3 class="fc-forside" ref={forside} tabIndex={-1}>
          {aktuelt.forside || 'Kort uden forside'}
        </h3>
        {vendt && (
          <div class="fc-bagside" ref={bagside} tabIndex={-1} aria-label="Svaret">
            {'html' in aktuelt.bagside ? (
              // HTML'en er lavet ved build ud fra sidens egne emnesider
              <div class="fc-forklaring" dangerouslySetInnerHTML={{ __html: aktuelt.bagside.html }} />
            ) : (
              <p class="fc-tekst">{aktuelt.bagside.tekst || 'Kortet har ingen bagside.'}</p>
            )}
            {aktuelt.url && (
              <p class="fc-link">
                <a href={aktuelt.url}>Læs om {aktuelt.forside} på emnesiden</a>
              </p>
            )}
            {aktuelt.verificeret === false && (
              <p class="fc-ikke-verificeret">Emnesiden er ikke gennemlæst endnu, så tjek forklaringen med dine noter.</p>
            )}
          </div>
        )}
      </article>

      {/* Hver sin nøgle, så "Vis svaret" ikke genbruges som "Ikke endnu" (et dobbelttryk må ikke svare) */}
      {vendt ? (
        <div class="fc-svar-knapper" key="svar">
          <button type="button" class="vaerktoej-knap fc-ikke" onClick={() => svar(false)}>
            Ikke endnu
          </button>
          <button type="button" class="vaerktoej-knap vaerktoej-knap-primaer fc-kunne" onClick={() => svar(true)}>
            Det kunne jeg
          </button>
        </div>
      ) : (
        <div class="fc-svar-knapper" key="vend">
          <button type="button" class="vaerktoej-knap vaerktoej-knap-primaer fc-vend" onClick={() => saetVendt(true)}>
            Vis svaret
          </button>
        </div>
      )}
      <p class="fc-hjaelp">
        {vendt
          ? 'Var du i tvivl, så vælg "Ikke endnu". Så kommer kortet igen sidst i runden.'
          : 'Sig eller skriv svaret for dig selv først, og vend så kortet.'}
      </p>
      <p class="fc-stop">
        <button type="button" class="vaerktoej-knap" onClick={onSlut}>
          Stop runden
        </button>
        <span class="vaerktoej-note">Det, du har svaret, er gemt. Du kunne {kunne} kort i denne runde.</span>
      </p>
    </section>
  );
}
