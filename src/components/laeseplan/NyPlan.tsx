// Formularen til en ny læseplan: eksamen, fag, forløb og startdag.

import { useEffect, useRef, useState } from 'preact/hooks';
import { Ikon, StatusIkon } from '../pensum/Ikon';
import { dageTekst, datoTekst } from '../../lib/nedtaelling';
import { type Plan, MAKS_NAVN, fordel, nytId, planFejl, sorter, standardStart } from '../../lib/laeseplan';
import { STATUS_TEKST, type Status } from '../../lib/pensum';

export interface PensumFag {
  id: string;
  navn: string;
  forloeb: { id: string; navn: string; status: Status }[];
}

interface Props {
  idag: string;
  /** Kommende eksamener fra nedtællingen, den næste først */
  eksamener: { navn: string; dato: string; dage: number }[];
  pensum: PensumFag[];
  brugteIder: ReadonlySet<string>;
  links: { nedtaelling: string; pensum: string };
  onOpret: (plan: Plan) => void;
  onAnnuller?: () => void;
}

const ANDEN = 'anden';

export default function NyPlan({ idag, eksamener, pensum, brugteIder, links, onOpret, onAnnuller }: Props) {
  const fagMedForloeb = pensum.filter((f) => f.forloeb.length > 0);
  const [eksamenValg, saetEksamenValg] = useState(eksamener.length > 0 ? '0' : ANDEN);
  const [egetNavn, saetEgetNavn] = useState('');
  const [egenDato, saetEgenDato] = useState('');
  const [fagId, saetFagId] = useState(fagMedForloeb[0]?.id ?? '');
  const [valgte, saetValgte] = useState<ReadonlySet<string>>(() => new Set(fagMedForloeb[0]?.forloeb.map((f) => f.id)));
  const [start, saetStart] = useState<string | null>(null);
  const [fejl, saetFejl] = useState('');
  const fejlRef = useRef<HTMLParagraphElement>(null);

  const valgtEksamen = eksamenValg === ANDEN ? null : eksamener[Number(eksamenValg)];
  const eksamensdato = valgtEksamen ? valgtEksamen.dato : egenDato;
  const fag = fagMedForloeb.find((f) => f.id === fagId);
  // Startdagen følger eksamen, indtil eleven selv vælger en
  const startdag = start ?? (eksamensdato ? standardStart(idag, eksamensdato) : idag);

  // Står den valgte eksamen ikke i nedtællingen mere, vælges den første
  useEffect(() => {
    if (eksamenValg !== ANDEN && !eksamener[Number(eksamenValg)]) saetEksamenValg(eksamener.length > 0 ? '0' : ANDEN);
  }, [eksamener, eksamenValg]);

  function vaelgFag(id: string) {
    saetFagId(id);
    saetValgte(new Set(fagMedForloeb.find((f) => f.id === id)?.forloeb.map((f) => f.id)));
  }

  function skift(id: string, valgt: boolean) {
    const ny = new Set(valgte);
    if (valgt) ny.add(id);
    else ny.delete(id);
    saetValgte(ny);
  }

  function lav(haendelse: Event) {
    haendelse.preventDefault();
    const forloeb = (fag?.forloeb ?? []).filter((f) => valgte.has(f.id));
    const besked = !fag
      ? 'Vælg et fag fra pensumtjeklisten.'
      : planFejl(startdag, eksamensdato, idag, forloeb.length);
    if (besked) {
      saetFejl(besked);
      // Vent, til beskeden står på siden
      requestAnimationFrame(() => fejlRef.current?.focus());
      return;
    }
    saetFejl('');
    const navn =
      (valgtEksamen ? valgtEksamen.navn : egetNavn.trim().replace(/\s+/g, ' ').slice(0, MAKS_NAVN)) || `Eksamen i ${fag!.navn}`;
    onOpret({
      id: nytId(brugteIder),
      navn,
      eksamen: eksamensdato,
      fag: fag!.navn,
      fagId: fag!.id,
      forloeb: forloeb.map((f) => ({ id: f.id, navn: f.navn, status: f.status })),
      dage: fordel(forloeb, startdag, eksamensdato),
    });
  }

  const sorteret = fag ? sorter(fag.forloeb) : [];

  return (
    <form class="lp-ny" onSubmit={lav} noValidate aria-labelledby="lp-ny-overskrift">
      <h2 class="lp-overskrift" id="lp-ny-overskrift" tabIndex={-1}>
        Lav en ny læseplan
      </h2>

      <fieldset class="lp-trin">
        <legend>1. Eksamen</legend>
        {eksamener.length > 0 ? (
          <div class="vaerktoej-felt">
            <label for="lp-eksamen">Vælg en eksamen fra nedtællingen</label>
            <select
              id="lp-eksamen"
              class="vaerktoej-input"
              value={eksamenValg}
              onChange={(h) => {
                saetEksamenValg((h.target as HTMLSelectElement).value);
                saetStart(null);
              }}
            >
              {eksamener.map((e, i) => (
                <option value={String(i)} key={`${e.dato}-${i}`}>
                  {e.navn || 'Eksamen uden navn'}, {datoTekst(e.dato, false)} ({dageTekst(e.dage)})
                </option>
              ))}
              <option value={ANDEN}>En anden eksamen</option>
            </select>
          </div>
        ) : (
          <p class="vaerktoej-note">
            Du har ingen eksamener i <a href={links.nedtaelling}>nedtællingen</a>. Skriv eksamen her, eller tilføj den i
            nedtællingen først.
          </p>
        )}
        {eksamenValg === ANDEN && (
          <div class="lp-felter">
            <div class="vaerktoej-felt">
              <label for="lp-eget-navn">Navn på eksamen (frivilligt)</label>
              <input
                id="lp-eget-navn"
                class="vaerktoej-input"
                type="text"
                value={egetNavn}
                maxLength={MAKS_NAVN}
                placeholder="fx Matematik A, skriftlig"
                autoComplete="off"
                onInput={(h) => saetEgetNavn((h.target as HTMLInputElement).value)}
              />
            </div>
            <div class="vaerktoej-felt">
              <label for="lp-egen-dato">Dato</label>
              <input
                id="lp-egen-dato"
                class="vaerktoej-input"
                type="date"
                value={egenDato}
                min={idag}
                onInput={(h) => {
                  saetEgenDato((h.target as HTMLInputElement).value);
                  saetStart(null);
                }}
              />
            </div>
          </div>
        )}
      </fieldset>

      <fieldset class="lp-trin">
        <legend>2. Forløb</legend>
        {fagMedForloeb.length === 0 ? (
          <p class="vaerktoej-note">
            Læseplanen bruger forløbene fra din <a href={links.pensum}>pensumtjekliste</a>. Tilføj et fag og dets forløb
            der, og kom så tilbage hertil.
          </p>
        ) : (
          <>
            <div class="vaerktoej-felt">
              <label for="lp-fag">Fag fra pensumtjeklisten</label>
              <select
                id="lp-fag"
                class="vaerktoej-input"
                value={fagId}
                onChange={(h) => vaelgFag((h.target as HTMLSelectElement).value)}
              >
                {fagMedForloeb.map((f) => (
                  <option value={f.id} key={f.id}>
                    {f.navn}
                  </option>
                ))}
              </select>
            </div>
            <p class="lp-hjaelp" id="lp-forloeb-hjaelp">
              Vælg de forløb, du skal repetere. Dem, du ikke er i gang med, kommer først.
            </p>
            <ul class="lp-forloeb" aria-describedby="lp-forloeb-hjaelp">
              {sorteret.map((f) => (
                <li key={f.id}>
                  <label class="lp-valg">
                    <input type="checkbox" checked={valgte.has(f.id)} onChange={(h) => skift(f.id, h.currentTarget.checked)} />
                    <span class="lp-boks" aria-hidden="true">
                      <Ikon navn="flueben" />
                    </span>
                    <StatusIkon status={f.status} />
                    <span>
                      {f.navn}
                      <span class="lp-svag"> · {STATUS_TEKST[f.status]}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
      </fieldset>

      <fieldset class="lp-trin">
        <legend>3. Start</legend>
        <div class="vaerktoej-felt">
          <label for="lp-start">Planen starter</label>
          <input
            id="lp-start"
            class="vaerktoej-input lp-dato"
            type="date"
            value={startdag}
            min={idag}
            max={eksamensdato || undefined}
            onInput={(h) => saetStart((h.target as HTMLInputElement).value)}
          />
        </div>
        <p class="lp-hjaelp">Som udgangspunkt starter planen i dag eller fire uger før eksamen.</p>
      </fieldset>

      {fejl && (
        <p class="vaerktoej-fejl" ref={fejlRef} tabIndex={-1} role="alert">
          {fejl}
        </p>
      )}
      <div class="lp-knapper">
        <button type="submit" class="vaerktoej-knap vaerktoej-knap-primaer">
          Lav planen
        </button>
        {onAnnuller && (
          <button type="button" class="vaerktoej-knap" onClick={onAnnuller}>
            Annuller
          </button>
        )}
      </div>
    </form>
  );
}
