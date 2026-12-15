// Nedtællingen på /vaerktoejer/nedtaelling/. Eleven skriver sine eksamener
// ind med navn og dato. Listen gemmes under gh:v1:nedtaelling, og forsiden
// viser den næste eksamen ud fra de samme data. Logikken ligger i
// src/lib/nedtaelling.ts.

import { useEffect, useRef, useState } from 'preact/hooks';
import Fortryd, { type FortrydInfo } from '../Fortryd';
import { NOEGLER, gem, hentJson, kanGemme } from '../../lib/lager';
import {
  MAKS_EKSAMENER,
  MAKS_NAVN,
  type Eksamen,
  dageTekst,
  datoForDag,
  datoTekst,
  erDato,
  laesEksamener,
  opdel,
  rensNavn,
} from '../../lib/nedtaelling';

function hentEksamener(): Eksamen[] {
  return laesEksamener(hentJson(NOEGLER.nedtaelling));
}

export default function Nedtaelling() {
  const [eksamener, saetEksamener] = useState<Eksamen[]>(hentEksamener);
  const [idag, saetIdag] = useState(() => datoForDag(new Date()));
  const [gemmer] = useState(kanGemme);
  const [retter, saetRetter] = useState<number | null>(null);
  const [besked, saetBesked] = useState('');
  const [fortryd, saetFortryd] = useState<FortrydInfo | null>(null);
  const fortrydNr = useRef(0);
  const listeOverskrift = useRef<HTMLHeadingElement>(null);
  const fokusEfter = useRef<string | null>(null);

  useEffect(() => {
    // Ligger siden åben til næste dag, skal antallet af dage passe, når man kommer tilbage
    const opdaterDag = () => saetIdag(datoForDag(new Date()));
    // Ændrer man listen i en anden fane, følger denne fane med
    const andenFane = (haendelse: StorageEvent) => {
      if (haendelse.key === NOEGLER.nedtaelling) saetEksamener(hentEksamener());
    };
    document.addEventListener('visibilitychange', opdaterDag);
    window.addEventListener('focus', opdaterDag);
    window.addEventListener('storage', andenFane);
    return () => {
      document.removeEventListener('visibilitychange', opdaterDag);
      window.removeEventListener('focus', opdaterDag);
      window.removeEventListener('storage', andenFane);
    };
  }, []);

  // Flytter fokus efter en ændring, så man ikke ryger tilbage til toppen af siden
  useEffect(() => {
    const vaelger = fokusEfter.current;
    if (!vaelger) return;
    fokusEfter.current = null;
    const element = vaelger === 'liste' ? listeOverskrift.current : document.querySelector<HTMLElement>(vaelger);
    element?.focus();
  });

  function gemListe(ny: Eksamen[]) {
    saetEksamener(ny);
    // Vil browseren ikke gemme, virker siden videre uden (der står en note om det)
    gem(NOEGLER.nedtaelling, JSON.stringify({ eksamener: ny }));
  }

  function kanFortrydes(tekst: string, foer: Eksamen[]) {
    fortrydNr.current += 1;
    saetFortryd({ nr: fortrydNr.current, besked: tekst, fortryd: () => gemListe(foer) });
  }

  function tilfoej(eksamen: Eksamen) {
    gemListe([...eksamener, eksamen]);
    saetBesked(`${eksamen.navn} er tilføjet.`);
  }

  function ret(nr: number, eksamen: Eksamen) {
    gemListe(eksamener.map((gammel, i) => (i === nr ? eksamen : gammel)));
    saetRetter(null);
    saetBesked(`${eksamen.navn} er rettet.`);
    fokusEfter.current = `[data-ret="${nr}"]`;
  }

  function slet(nr: number) {
    const foer = eksamener;
    const navn = foer[nr]?.navn || 'Eksamen';
    gemListe(foer.filter((_, i) => i !== nr));
    if (retter !== null) saetRetter(null);
    saetBesked('');
    kanFortrydes(`${navn} er slettet.`, foer);
    fokusEfter.current = 'liste';
  }

  function sletOverstaaede() {
    const foer = eksamener;
    const tilbage = foer.filter((eksamen) => eksamen.dato >= idag);
    const antal = foer.length - tilbage.length;
    gemListe(tilbage);
    saetRetter(null);
    saetBesked('');
    kanFortrydes(antal === 1 ? 'Den overståede eksamen er slettet.' : `${antal} overståede eksamener er slettet.`, foer);
    fokusEfter.current = 'liste';
  }

  const { kommende, overstaaede } = opdel(eksamener, idag);
  const fuld = eksamener.length >= MAKS_EKSAMENER;

  function visEksamen(eksamen: (typeof kommende)[number], naeste: boolean) {
    if (retter === eksamen.nr) {
      return (
        <li class="nt-eksamen nt-retter" key={eksamen.nr}>
          <Formular
            id={`nt-ret-${eksamen.nr}`}
            overskrift={`Ret ${eksamen.navn}`}
            start={eksamen}
            knap="Gem"
            onGem={(ny) => ret(eksamen.nr, ny)}
            onAnnuller={() => {
              saetRetter(null);
              fokusEfter.current = `[data-ret="${eksamen.nr}"]`;
            }}
          />
        </li>
      );
    }
    const overstaaet = eksamen.dage < 0;
    return (
      <li class={`nt-eksamen${naeste ? ' nt-naeste' : ''}${overstaaet ? ' nt-overstaaet' : ''}`} key={eksamen.nr}>
        <p class="nt-dage" aria-hidden="true">
          {eksamen.dage === 0 ? (
            <span class="nt-tal-ord">I dag</span>
          ) : overstaaet ? (
            <span class="nt-tal-ord">Slut</span>
          ) : (
            <>
              <span class="nt-tal">{eksamen.dage}</span>
              <span class="nt-enhed">{eksamen.dage === 1 ? 'dag' : 'dage'}</span>
            </>
          )}
        </p>
        <div class="nt-info">
          <h3 class="nt-navn">{eksamen.navn || 'Eksamen uden navn'}</h3>
          <p class="nt-dato">
            {datoTekst(eksamen.dato)}, {dageTekst(eksamen.dage)}
          </p>
        </div>
        <div class="nt-knapper">
          <button
            type="button"
            class="vaerktoej-knap"
            data-ret={eksamen.nr}
            aria-label={`Ret ${eksamen.navn || 'eksamen'}`}
            onClick={() => {
              saetRetter(eksamen.nr);
              saetBesked('');
            }}
          >
            Ret
          </button>
          <button
            type="button"
            class="vaerktoej-knap"
            aria-label={`Slet ${eksamen.navn || 'eksamen'}`}
            onClick={() => slet(eksamen.nr)}
          >
            Slet
          </button>
        </div>
      </li>
    );
  }

  return (
    <div class="nt">
      {fuld ? (
        <p class="vaerktoej-note">Du har skrevet {MAKS_EKSAMENER} eksamener ind. Slet nogle, før du tilføjer flere.</p>
      ) : (
        <Formular id="nt-ny" overskrift="Tilføj en eksamen" start={{ navn: '', dato: '' }} knap="Tilføj" ryd onGem={tilfoej} />
      )}

      <p class="nt-besked" role="status">
        {besked}
      </p>

      <h2 class="nt-overskrift" ref={listeOverskrift} tabIndex={-1}>
        Dine eksamener
      </h2>
      {kommende.length === 0 ? (
        <p class="nt-tom">
          {overstaaede.length > 0
            ? 'Du har ingen eksamener foran dig.'
            : 'Du har ikke skrevet nogen eksamener ind endnu.'}
        </p>
      ) : (
        <ol class="nt-liste">{kommende.map((eksamen, i) => visEksamen(eksamen, i === 0))}</ol>
      )}

      {overstaaede.length > 0 && (
        <section class="nt-overstaaede" aria-labelledby="nt-overstaaede">
          <h2 id="nt-overstaaede" class="nt-overskrift">
            Overstået
          </h2>
          <ol class="nt-liste">{overstaaede.map((eksamen) => visEksamen(eksamen, false))}</ol>
          <button type="button" class="vaerktoej-knap" onClick={sletOverstaaede}>
            {overstaaede.length === 1 ? 'Slet den overståede eksamen' : 'Slet de overståede eksamener'}
          </button>
        </section>
      )}

      {!gemmer && (
        <p class="vaerktoej-note">
          Din browser vil ikke gemme, så eksamenerne forsvinder, når du lukker siden. Forsiden kan heller ikke vise den
          næste eksamen.
        </p>
      )}

      <Fortryd
        info={fortryd}
        onFortryd={() => {
          fortryd?.fortryd();
          saetFortryd(null);
          fokusEfter.current = 'liste';
        }}
        onLuk={() => saetFortryd(null)}
      />
    </div>
  );
}

interface FormularProps {
  id: string;
  overskrift: string;
  start: Eksamen;
  knap: string;
  /** Tøm felterne efter gem (når man tilføjer) */
  ryd?: boolean;
  onGem: (eksamen: Eksamen) => void;
  onAnnuller?: () => void;
}

function Formular({ id, overskrift, start, knap, ryd = false, onGem, onAnnuller }: FormularProps) {
  const [navn, saetNavn] = useState(start.navn);
  const [dato, saetDato] = useState(start.dato);
  const [fejl, saetFejl] = useState<{ navn?: string; dato?: string }>({});
  const navnFelt = useRef<HTMLInputElement>(null);
  const datoFelt = useRef<HTMLInputElement>(null);

  // Når man retter, starter man i navnefeltet
  useEffect(() => {
    if (onAnnuller) navnFelt.current?.focus();
  }, []);

  function indsend(haendelse: Event) {
    haendelse.preventDefault();
    const rent = rensNavn(navn);
    const nyeFejl: { navn?: string; dato?: string } = {};
    if (!rent) nyeFejl.navn = 'Skriv, hvilken eksamen det er.';
    if (!dato) nyeFejl.dato = 'Vælg en dato.';
    else if (!erDato(dato)) nyeFejl.dato = 'Skriv datoen som ÅÅÅÅ-MM-DD, fx 2027-05-20.';
    saetFejl(nyeFejl);
    if (nyeFejl.navn) {
      navnFelt.current?.focus();
      return;
    }
    if (nyeFejl.dato) {
      datoFelt.current?.focus();
      return;
    }
    onGem({ navn: rent, dato });
    if (ryd) {
      saetNavn('');
      saetDato('');
      navnFelt.current?.focus();
    }
  }

  return (
    <form class="nt-formular" onSubmit={indsend} noValidate aria-labelledby={`${id}-overskrift`}>
      <h2 id={`${id}-overskrift`} class={onAnnuller ? 'skjult-visuelt' : 'nt-overskrift'}>
        {overskrift}
      </h2>
      <div class="nt-felter">
        <div class="vaerktoej-felt nt-felt-navn">
          <label for={`${id}-navn`}>Eksamen</label>
          <input
            id={`${id}-navn`}
            ref={navnFelt}
            class="vaerktoej-input"
            type="text"
            value={navn}
            maxLength={MAKS_NAVN}
            placeholder="fx Matematik A, skriftlig"
            autoComplete="off"
            aria-invalid={fejl.navn ? 'true' : undefined}
            aria-describedby={fejl.navn ? `${id}-navn-fejl` : undefined}
            onInput={(h) => saetNavn((h.target as HTMLInputElement).value)}
          />
          {fejl.navn && (
            <p id={`${id}-navn-fejl`} class="vaerktoej-fejl">
              {fejl.navn}
            </p>
          )}
        </div>
        <div class="vaerktoej-felt nt-felt-dato">
          <label for={`${id}-dato`}>Dato</label>
          <input
            id={`${id}-dato`}
            ref={datoFelt}
            class="vaerktoej-input"
            type="date"
            value={dato}
            aria-invalid={fejl.dato ? 'true' : undefined}
            aria-describedby={fejl.dato ? `${id}-dato-fejl` : undefined}
            onInput={(h) => saetDato((h.target as HTMLInputElement).value)}
          />
          {fejl.dato && (
            <p id={`${id}-dato-fejl`} class="vaerktoej-fejl">
              {fejl.dato}
            </p>
          )}
        </div>
      </div>
      <div class="nt-formular-knapper">
        <button type="submit" class="vaerktoej-knap vaerktoej-knap-primaer">
          {knap}
        </button>
        {onAnnuller && (
          <button type="button" class="vaerktoej-knap" onClick={onAnnuller}>
            Annullér
          </button>
        )}
      </div>
    </form>
  );
}
