// Karaktergennemsnittet på /vaerktoejer/gennemsnit/. Logikken og reglerne
// (med paragraffer) ligger i src/lib/gennemsnit.ts. Data gemmes under
// gh:v1:gennemsnit. Resultatet er vejledende.

import { useEffect, useRef, useState } from 'preact/hooks';
import Fortryd, { type FortrydInfo } from '../Fortryd';
import {
  type Fag,
  KARAKTERER,
  MAKS_FAG,
  MAKS_NAVN,
  SLAGS,
  SLAGS_NAVN,
  type Slags,
  beregn,
  erKarakter,
  fagFraPensum,
  karakterTekst,
  laesGennemsnit,
  maksKarakterer,
  nytId,
  talTekst,
} from '../../lib/gennemsnit';
import { NOEGLER, gem, hentJson, hentPensum, kanGemme } from '../../lib/lager';
import { laesPensum } from '../../lib/pensum';

const GRUNDFORLOEB = ['Almen sprogforståelse', 'Naturvidenskabeligt grundforløb'];

function hentPensumFag() {
  try {
    return laesPensum(hentPensum(laesPensum)).fag.map((f) => ({ navn: f.navn, niveau: f.niveau }));
  } catch {
    return [];
  }
}

export default function Gennemsnit() {
  const [fag, saetFag] = useState<Fag[]>(() => laesGennemsnit(hentJson(NOEGLER.gennemsnit)).fag);
  const [gemmer] = useState(kanGemme);
  const [pensumFag] = useState(hentPensumFag);
  const [besked, saetBesked] = useState('');
  const [fortryd, saetFortryd] = useState<FortrydInfo | null>(null);
  const fortrydNr = useRef(0);
  const fokusEfter = useRef<string | null>(null);
  const listeOverskrift = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const vaelger = fokusEfter.current;
    if (!vaelger) return;
    fokusEfter.current = null;
    const element = vaelger === 'liste' ? listeOverskrift.current : document.getElementById(vaelger);
    element?.focus();
  });

  function gemListe(ny: Fag[]) {
    saetFag(ny);
    gem(NOEGLER.gennemsnit, JSON.stringify({ fag: ny }));
  }

  function brugteId(): Set<string> {
    return new Set(fag.map((f) => f.id));
  }

  function aendr(id: string, aendring: (f: Fag) => Fag) {
    gemListe(fag.map((f) => (f.id === id ? aendring(f) : f)));
  }

  function tilfoej(nye: Fag[], tekst: string) {
    const plads = MAKS_FAG - fag.length;
    const med = nye.slice(0, plads);
    if (med.length === 0) return;
    gemListe([...fag, ...med]);
    saetBesked(tekst);
    fokusEfter.current = `gs-${med[0].id}-navn`;
  }

  function tilfoejFag() {
    const id = nytId(brugteId());
    tilfoej([{ id, navn: '', slags: 'A', karakterer: [null] }], 'Et nyt fag er tilføjet.');
  }

  const manglerSrp = !fag.some((f) => f.slags === 'SRP');
  const manglerGf = GRUNDFORLOEB.filter(
    (navn) => !fag.some((f) => f.slags === 'GF' && f.navn.toLocaleLowerCase('da') === navn.toLocaleLowerCase('da')),
  );

  function tilfoejFaste() {
    const brugte = brugteId();
    const nye: Fag[] = [];
    const lav = (navn: string, slags: Slags) => {
      const id = nytId(brugte);
      brugte.add(id);
      nye.push({ id, navn, slags, karakterer: [null] });
    };
    if (manglerSrp) lav('Studieretningsprojekt', 'SRP');
    for (const navn of manglerGf) lav(navn, 'GF');
    tilfoej(nye, 'SRP og prøverne i grundforløbet er tilføjet.');
  }

  const nyeFraPensum = fagFraPensum(pensumFag, fag, brugteId());

  function hentFraPensum() {
    const antal = nyeFraPensum.length;
    tilfoej(nyeFraPensum, antal === 1 ? '1 fag er hentet fra pensumtjeklisten.' : `${antal} fag er hentet fra pensumtjeklisten.`);
  }

  function slet(et: Fag) {
    const foer = fag;
    gemListe(fag.filter((f) => f.id !== et.id));
    saetBesked('');
    fortrydNr.current += 1;
    saetFortryd({ nr: fortrydNr.current, besked: `${et.navn.trim() || 'Faget'} er slettet.`, fortryd: () => gemListe(foer) });
    fokusEfter.current = 'liste';
  }

  function sletAlle() {
    const foer = fag;
    gemListe([]);
    saetBesked('');
    fortrydNr.current += 1;
    saetFortryd({ nr: fortrydNr.current, besked: 'Alle fag er slettet.', fortryd: () => gemListe(foer) });
    fokusEfter.current = 'liste';
  }

  const resultat = beregn(fag);
  const fuld = fag.length >= MAKS_FAG;

  return (
    <div class="gs">
      <h2 class="gs-overskrift" ref={listeOverskrift} tabIndex={-1}>
        Dine fag og karakterer
      </h2>

      {fag.length === 0 ? (
        <p class="gs-tom">Tilføj dine fag, og vælg de karakterer, du har fået eller forventer at få.</p>
      ) : (
        <ol class="gs-liste">
          {fag.map((et) => (
            <FagRaekke
              key={et.id}
              fag={et}
              onAendr={(aendring) => aendr(et.id, aendring)}
              onSlet={() => slet(et)}
            />
          ))}
        </ol>
      )}

      <div class="gs-knapper">
        <button type="button" class="vaerktoej-knap vaerktoej-knap-primaer" onClick={tilfoejFag} disabled={fuld}>
          Tilføj fag
        </button>
        {(manglerSrp || manglerGf.length > 0) && (
          <button type="button" class="vaerktoej-knap" onClick={tilfoejFaste} disabled={fuld}>
            Tilføj SRP og grundforløbet
          </button>
        )}
        {nyeFraPensum.length > 0 && (
          <button type="button" class="vaerktoej-knap" onClick={hentFraPensum} disabled={fuld}>
            Hent fag fra pensumtjeklisten
          </button>
        )}
      </div>
      {fuld && <p class="vaerktoej-note">Der kan højst være {MAKS_FAG} fag i listen.</p>}
      <p class="gs-besked" role="status">
        {besked}
      </p>

      <section class="gs-resultat" aria-labelledby="gs-resultat">
        <h2 id="gs-resultat" class="gs-overskrift">
          Resultat <span class="gs-vejledende">Vejledende</span>
        </h2>
        {resultat.foreloebigt === null ? (
          <p>Vælg mindst én karakter, så regner siden dit gennemsnit ud.</p>
        ) : (
          <>
            <dl class="gs-tal">
              <div>
                <dt>Foreløbigt eksamensresultat</dt>
                <dd>{talTekst(resultat.foreloebigt)}</dd>
              </div>
              <div>
                <dt>Eksamensresultat</dt>
                <dd>{talTekst(resultat.eksamensresultat ?? resultat.foreloebigt)}</dd>
              </div>
            </dl>
            <p>
              {resultat.faktor === 1
                ? `Du har ${resultat.antalA} fag på A-niveau med karakter, så de to resultater er ens. Med fem fag på A-niveau ganges det foreløbige resultat med 1,03 og med seks eller flere med 1,06.`
                : `Du har ${resultat.antalA} fag på A-niveau, så det foreløbige resultat er ganget med ${talTekst(resultat.faktor)}.`}
            </p>
            <p class={resultat.bestaaet ? 'gs-bestaaet' : 'gs-ikke-bestaaet'}>
              {resultat.bestaaet
                ? 'Det foreløbige eksamensresultat er mindst 2,0. Det opfylder kravet om et gennemsnit på mindst 2,0. Der er også andre krav for at bestå.'
                : 'Det foreløbige eksamensresultat er under 2,0. Du skal have mindst 2,0 for at bestå, og der rundes ikke op.'}
            </p>
            <p class="vaerktoej-note">
              Regnet ud fra {resultat.antal} {resultat.antal === 1 ? 'karakter' : 'karakterer'}. Dit rigtige resultat står på
              dit eksamensbevis med én decimal, så det kan afvige lidt fra tallene her.
            </p>
          </>
        )}
      </section>

      {fag.length > 0 && (
        <button type="button" class="vaerktoej-knap gs-ryd" onClick={sletAlle}>
          Slet alle fag
        </button>
      )}

      {!gemmer && (
        <p class="vaerktoej-note">Din browser vil ikke gemme, så dine fag forsvinder, når du lukker siden.</p>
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

interface FagProps {
  fag: Fag;
  onAendr: (aendring: (f: Fag) => Fag) => void;
  onSlet: () => void;
}

function FagRaekke({ fag, onAendr, onSlet }: FagProps) {
  const id = `gs-${fag.id}`;
  const navn = fag.navn.trim() || 'faget';
  const maks = maksKarakterer(fag.slags);

  function saetKarakter(nr: number, vaerdi: string) {
    const tal = vaerdi === '' ? null : Number(vaerdi);
    onAendr((f) => ({ ...f, karakterer: f.karakterer.map((k, i) => (i === nr ? (erKarakter(tal) ? tal : null) : k)) }));
  }

  return (
    <li class="gs-fag">
      <div class="gs-fag-top">
        <div class="vaerktoej-felt gs-felt-navn">
          <label for={`${id}-navn`}>Fag</label>
          <input
            id={`${id}-navn`}
            class="vaerktoej-input"
            type="text"
            value={fag.navn}
            maxLength={MAKS_NAVN}
            placeholder="fx Dansk"
            autoComplete="off"
            onInput={(h) => {
              const ny = (h.target as HTMLInputElement).value;
              onAendr((f) => ({ ...f, navn: ny }));
            }}
          />
        </div>
        <div class="vaerktoej-felt gs-felt-slags">
          <label for={`${id}-slags`}>Niveau</label>
          <select
            id={`${id}-slags`}
            class="vaerktoej-input"
            value={fag.slags}
            onChange={(h) => {
              const slags = (h.target as HTMLSelectElement).value as Slags;
              onAendr((f) => ({ ...f, slags, karakterer: f.karakterer.slice(0, maksKarakterer(slags)) }));
            }}
          >
            {SLAGS.map((s) => (
              <option value={s} key={s}>
                {SLAGS_NAVN[s]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset class="gs-karakterer">
        <legend>{maks === 1 ? 'Karakter' : 'Karakterer'}</legend>
        <div class="gs-karakter-liste">
          {fag.karakterer.map((k, nr) => (
            <div class="gs-karakter" key={nr}>
              <select
                class="vaerktoej-input"
                aria-label={`Karakter ${nr + 1} i ${navn}`}
                value={k === null ? '' : String(k)}
                onChange={(h) => saetKarakter(nr, (h.target as HTMLSelectElement).value)}
              >
                <option value="">–</option>
                {KARAKTERER.map((karakter) => (
                  <option value={String(karakter)} key={karakter}>
                    {karakterTekst(karakter)}
                  </option>
                ))}
              </select>
              {fag.karakterer.length > 1 && (
                <button
                  type="button"
                  class="vaerktoej-knap gs-fjern"
                  aria-label={`Fjern karakter ${nr + 1} i ${navn}`}
                  onClick={() => onAendr((f) => ({ ...f, karakterer: f.karakterer.filter((_, i) => i !== nr) }))}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {fag.karakterer.length < maks && (
            <button
              type="button"
              class="vaerktoej-knap"
              aria-label={`Tilføj en karakter i ${navn}`}
              onClick={() => onAendr((f) => ({ ...f, karakterer: [...f.karakterer, null] }))}
            >
              + Karakter
            </button>
          )}
        </div>
      </fieldset>

      <button type="button" class="vaerktoej-knap gs-slet" aria-label={`Slet ${navn}`} onClick={onSlet}>
        Slet
      </button>
    </li>
  );
}
